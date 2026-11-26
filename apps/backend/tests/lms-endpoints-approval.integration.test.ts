import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { bootLmsEndpointRuntime, repositoryDir } from "./helpers/lms-endpoint-runtime";
import type { EnrolmentProvisioner } from "../src/lms/enrolment/approve";
import type { Core } from "@strapi/strapi";
import { LMS_SCHEMAS, validateLmsValue } from "../src/lms/http/schemas";
import { startLmsEnrolmentApprovalAction, registerLmsEnrolmentApprovalRoute } from "../src/lms/enrolment/admin-routes";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

const LEAD = "api::lms-enrolment.lms-enrolment";
const USER = "api::idambox-user.idambox-user";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
const EVENT = "api::lms-event-log.lms-event-log";
const ACTION = "admin::lms.enrolment.approve";
const approval = () => require(path.join(repositoryDir, "apps/backend/dist/src/lms/enrolment/approve.js")) as typeof import("../src/lms/enrolment/approve");

/** Amendment 1: a transition reports passwordSetup; a replay of the same approval does not. */
const withoutSetup = <T extends object>(result: { data: T }) => {
  const { passwordSetup: _ignored, ...data } = result.data as T & { passwordSetup?: unknown };
  return { data };
};
const assertApprovalShape = (result: { data: object }) => validateLmsValue(LMS_SCHEMAS.LmsAdminApproveEnrolmentResponse, withoutSetup(result));

async function adminSession(strapi: Core.Strapi, permitted: boolean) {
  const name = permitted ? "approver" : "observer";
  const role = await strapi.db.query("admin::role").create({ data: { name: `LMS ${name}`, code: `lms-${name}` } });
  if (permitted) await strapi.db.query("admin::permission").create({ data: { action: ACTION, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
  const admin = await strapi.db.query("admin::user").create({ data: {
    firstname: "Approval", lastname: "Operator", email: `${name}@example.test`, isActive: true, roles: [role.id],
  } });
  const session = await strapi.sessionManager("admin").generateRefreshToken(String(admin.id), `${name}-device`, { type: "session" });
  const access = await strapi.sessionManager("admin").generateAccessToken(session.token);
  assert.ok("token" in access);
  return access.token;
}

test("register declares the exact admin action and bootstrap mounts its separately authenticated route", async () => {
  const seen: string[] = [];
  const groups: unknown[] = [];
  let mounted: unknown;
  const host = {
    service: (name: string) => {
      assert.equal(name, "admin::permission");
      return { actionProvider: { registerMany: async (actions: unknown) => {
        assert.deepEqual(actions, [{ uid: "lms.enrolment.approve", pluginName: "admin", section: "settings", displayName: "Approve LMS enrolment", category: "LMS" }]);
        seen.push("action");
      } } };
    },
    server: { routes: (routes: unknown) => { seen.push("route"); mounted = routes; groups.push(routes); } },
  } as unknown as Core.Strapi;
  const previous = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "false";
  try {
    startLmsEnrolmentApprovalAction(host);
    await registerLmsEnrolmentApprovalRoute(host);
  } finally { if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous; }
  assert.deepEqual(seen, ["action", "route"]);
  const route = mounted as { type: string; prefix: string; routes: { method: string; path: string; handler: unknown; config: unknown }[] };
  assert.equal(route.type, "admin");
  assert.equal(route.prefix, "/lms");
  // With LMS off only the approve route is mounted; the password-setup resend joins it when LMS is on (amendment 1).
  assert.equal(route.routes.length, 1);
  assert.equal(route.routes[0].method, "POST");
  assert.equal(route.routes[0].path, "/enrolments/:enrolmentId/approve");
  assert.equal(typeof route.routes[0].handler, "function");
  assert.deepEqual(route.routes[0].config, {
    policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } },
      "admin::isAuthenticatedAdmin", { name: "admin::hasPermissions", config: { actions: [ACTION] } }], auth: { scope: [ACTION] },
  });
  const handler = route.routes[0].handler as (context: unknown) => Promise<void>;
  await assert.rejects(handler({ state: { user: { id: 1 } } }), { status: 401 });
  groups.length = 0;
  process.env.IDAMBOX_APP_LMS_ENABLED = "true";
  try {
    startLmsEnrolmentApprovalAction(host);
    await registerLmsEnrolmentApprovalRoute(host);
  } finally { if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous; }
  const enabled = (groups as (typeof route)[]).flatMap(group => { assert.equal(group.type, "admin"); assert.equal(group.prefix, "/lms"); return group.routes; });
  assert.deepEqual(enabled.map(item => `${item.method} ${item.path}`), ["POST /enrolments/:enrolmentId/approve", "POST /enrolments/:enrolmentId/password-setup"]);
  assert.deepEqual(enabled[1].config, enabled[0].config);
  await assert.rejects((enabled[1].handler as (context: unknown) => Promise<void>)({ state: { user: { id: 1 } }, params: {}, request: {} }), { status: 401 });
});

test("a stored approval grant survives the admin boot-time cleanup of unknown permissions", async () => {
  const runtime = await bootLmsEndpointRuntime("approval_grant_cleanup");
  const { strapi } = runtime;
  try {
    const role = await strapi.db.query("admin::role").create({ data: { name: "LMS cleanup", code: "lms-cleanup" } });
    await strapi.db.query("admin::permission").create({ data: { action: ACTION, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    const stale = await strapi.db.query("admin::permission").create({ data: { action: "api::lms.unregistered", role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    assert.ok(strapi.service("admin::permission").actionProvider.has(ACTION));
    // The same cleanup the admin bootstrap runs before the application bootstrap on every start.
    await strapi.service("admin::permission").cleanPermissionsInDatabase();
    assert.equal(await strapi.db.query("admin::permission").count({ where: { action: ACTION, role: role.id } }), 1);
    assert.equal(await strapi.db.query("admin::permission").count({ where: { id: stale.id } }), 0, "the cleanup ran");
  } finally { await runtime.close(); }
});

test("permitted admin approves a pending lead atomically and repeats the linked result", async () => {
  const runtime = await bootLmsEndpointRuntime("approval_success");
  const { strapi } = runtime;
  try {
    const role = await strapi.db.query("admin::role").create({ data: { name: "LMS approver", code: "lms-approver" } });
    await strapi.db.query("admin::permission").create({ data: { action: ACTION, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    const admin = await strapi.db.query("admin::user").create({ data: {
      firstname: "Approval", lastname: "Operator", email: "approver@example.test", isActive: true, roles: [role.id],
    } });
    const session = await strapi.sessionManager("admin").generateRefreshToken(String(admin.id), "approval-device", { type: "session" });
    const access = await strapi.sessionManager("admin").generateAccessToken(session.token);
    assert.ok("token" in access);
    const campus = await strapi.documents("api::lms-campus.lms-campus").create({ data: { name: "Approval Campus", code: "APPROVAL" } });
    const lead = await strapi.documents(LEAD).create({ data: {
      firstName: "Ada", lastName: "Lovelace", contactEmail: "approval@example.test", enrolmentStatus: "PENDING",
      campus: campus.documentId, contactPhone: "0400111222", guardianName: "Guardian", guardianEmail: "guardian@example.test",
    } });
    let calls = 0;
    const provision: EnrolmentProvisioner = async (host, lockedLead) => {
      calls++;
      return host.documents(USER).create({ data: { username: "approved-learner", email: lockedLead.contactEmail,
        displayName: "Ada Lovelace", accountStatus: "active", protected: false, grantsGeneration: 0 } });
    };
    const restore = approval().setEnrolmentProvisionerForTests(strapi, provision);
    try {
      const before = await Promise.all([USER, PROFILE, EVENT].map(uid => strapi.db.query(uid as never).count({})));
      const send = () => runtime.request(`/lms/enrolments/${lead.documentId}/approve`, { method: "POST",
        headers: { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" }, body: JSON.stringify({ data: {} }) });
      const response = await send();
      assert.equal(response.status, 200, await response.clone().text());
      const body = await response.json() as { data: { documentId: string; enrolmentStatus: string; provisionedUser: { documentId: string } } };
      assertApprovalShape(body);
      // Provisioning is off in this runtime, so no password-setup email is sent (amendments 1 and 2).
      validateLmsValue(LMS_SCHEMAS.LmsAdminApproveEnrolmentResponse, body);
      assert.deepEqual(Object.keys(body.data).sort(), ["documentId", "enrolmentStatus", "passwordSetup", "provisionedUser"]);
      assert.equal((body.data as { passwordSetup?: string }).passwordSetup, "not-configured");
      assert.equal(body.data.documentId, lead.documentId);
      assert.equal(body.data.enrolmentStatus, "APPROVED");
      assert.deepEqual(Object.keys(body.data.provisionedUser), ["documentId"]);
      const stored = await strapi.db.query(LEAD).findOne({ where: { documentId: lead.documentId }, populate: ["provisionedUser"] });
      assert.equal(stored.enrolmentStatus, "APPROVED");
      assert.equal(stored.provisionedUser.documentId, body.data.provisionedUser.documentId);
      const profile = await strapi.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: body.data.provisionedUser.documentId } }, populate: ["campus"] });
      assert.equal(profile.enrolmentSource, "ENROL");
      assert.equal(profile.campus.documentId, campus.documentId);
      assert.equal(profile.contactPhone, "0400111222");
      assert.equal(profile.guardianEmail, "guardian@example.test");
      const user = await strapi.db.query(USER).findOne({ where: { documentId: body.data.provisionedUser.documentId }, populate: ["roles"] });
      assert.deepEqual(user.roles, []);
      const event = await strapi.db.query(EVENT).findOne({ where: { sourceDocumentId: lead.documentId } });
      assert.equal(event.eventType, "APPROVED");
      assert.equal(event.userDocumentId, body.data.provisionedUser.documentId);
      assert.deepEqual(event.payload, { adminId: admin.id });
      assert.deepEqual(await Promise.all([USER, PROFILE, EVENT].map(uid => strapi.db.query(uid as never).count({}))), before.map(n => n + 1));
      const repeat = await send();
      assert.equal(repeat.status, 200);
      assert.deepEqual(await repeat.json(), withoutSetup(body));
      assert.equal(calls, 1);
      assert.deepEqual(await Promise.all([USER, PROFILE, EVENT].map(uid => strapi.db.query(uid as never).count({}))), before.map(n => n + 1));
    } finally { restore(); }
  } finally { await runtime.close(); }
});

// Local database evidence remains executable when the host cannot bind an HTTP listener.
bothEngines("approval local transaction and private transition", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("approval_transaction", { dialect });
  const { strapi } = runtime;
  try {
    const admin = await strapi.db.query("admin::user").create({ data: {
      firstname: "Approval", lastname: "Operator", email: "local-operator@example.test", isActive: true,
    } });
    const lead = await strapi.documents(LEAD).create({ data: {
      firstName: "Local", lastName: "Learner", contactEmail: "local-learner@example.test", enrolmentStatus: "PENDING",
    } });
    const input = { params: { enrolmentId: lead.documentId }, body: { data: {} } };
    const snapshot = () => Promise.all([LEAD, USER, PROFILE, EVENT].map(uid => strapi.db.query(uid).findMany({ orderBy: { id: "asc" }, populate: true })));
    await t.test("local-only approval creates exact initial identity values without roles", async () => {
      const fresh = await strapi.documents(LEAD).create({ data: {
        firstName: "Ada", lastName: "Lovelace", contactEmail: "ada-local@example.test", enrolmentStatus: "PENDING",
      } });
      const writes: Record<string, unknown>[] = [];
      strapi.documents.use(async (context, next) => {
        if (context.uid === USER && context.action === "create") {
          const data = (context.params as { data: Record<string, unknown> }).data;
          writes.push({ ...data });
          if (data.email === "ada-local@example.test") {
            const { identityWriteAuthority } = require(path.join(repositoryDir, "apps/backend/dist/src/iam/identity/write-context")) as typeof import("../src/iam/identity/write-context");
            assert.equal(identityWriteAuthority(strapi, "create", undefined, data)?.operation, "create");
            for (const altered of [{ ...data, protected: true }, { ...data, roles: [] }, { ...data, identitySource: "source" },
              { ...data, username: "another-person" }, { ...data, externalSubject: "remote-victim" }]) {
              assert.equal(identityWriteAuthority(strapi, "create", undefined, altered), null);
            }
            assert.equal(identityWriteAuthority(strapi, "update", undefined, data), null);
            assert.equal(identityWriteAuthority(strapi, "create", "target", data), null);
            assert.equal(identityWriteAuthority({} as Core.Strapi, "create", undefined, data), null);
          }
        }
        return next();
      });
      const result = await approval().approveEnrolment(strapi, admin.id, { ...input, params: { enrolmentId: fresh.documentId } });
      assert.deepEqual(writes, [{ username: "ada-local@example.test", email: "ada-local@example.test", firstName: "Ada", lastName: "Lovelace",
        displayName: "Ada Lovelace", accountStatus: "active", protected: false }]);
      const user = await strapi.documents(USER).findOne({ documentId: result.data.provisionedUser.documentId, populate: { roles: true, identitySource: true } });
      assert.deepEqual(user?.roles, []);
      assert.equal(user?.identitySource, null);
      assert.equal(user?.externalSubject, null);
      assert.equal(user?.grantsGeneration, 0);
      assert.deepEqual(await approval().approveEnrolment(strapi, admin.id, { ...input, params: { enrolmentId: fresh.documentId } }), withoutSetup(result));
      assert.equal(writes.length, 1);
    });
    let calls = 0;
    const restore = approval().setEnrolmentProvisionerForTests(strapi, async host => {
      calls++;
      return host.documents(USER).create({ data: { username: "local-learner", email: "local-learner@example.test",
        displayName: "Local Learner", accountStatus: "active", protected: false, grantsGeneration: 0 } });
    });
    try {
      await t.test("unknown lead, disabled app and invalid input refuse before provisioning", async () => {
        const before = await snapshot();
        await assert.rejects(approval().approveEnrolment(strapi, admin.id, { ...input, params: { enrolmentId: "z".repeat(24) } }), { status: 404 });
        await assert.rejects(approval().approveEnrolment(strapi, admin.id, { ...input, body: { data: { provisionedUser: "x" } } }), { status: 400 });
        const enabled = process.env.IDAMBOX_APP_LMS_ENABLED;
        process.env.IDAMBOX_APP_LMS_ENABLED = "false";
        try { await assert.rejects(approval().approveEnrolment(strapi, admin.id, input), { status: 403 }); }
        finally { process.env.IDAMBOX_APP_LMS_ENABLED = enabled; }
        assert.deepEqual(await snapshot(), before);
        assert.equal(calls, 0);
      });
      await t.test("seam failure rolls back its new user", async () => {
        const before = await snapshot();
        const restoreFailure = approval().setEnrolmentProvisionerForTests(strapi, async host => {
          await host.documents(USER).create({ data: { username: "seam-failure", email: "seam-failure@example.test",
            displayName: "Seam failure", accountStatus: "active", protected: false, grantsGeneration: 0 } });
          throw new Error("provisioning unavailable");
        });
        try { await assert.rejects(approval().approveEnrolment(strapi, admin.id, input), /provisioning unavailable/); }
        finally { restoreFailure(); }
        assert.deepEqual(await snapshot(), before);
      });
      await t.test("audit storage failure rolls back every local write", async () => {
        const before = await snapshot();
        const unsubscribe = strapi.db.lifecycles.subscribe({ models: [EVENT], beforeCreate: () => { throw new Error("audit unavailable"); } });
        try { await assert.rejects(approval().approveEnrolment(strapi, admin.id, input), /audit unavailable/); }
        finally { unsubscribe(); }
        assert.deepEqual(await snapshot(), before);
      });
      await t.test("success creates one linked user, ENROL profile and audit; repeat has no side effects", async () => {
        const result = await approval().approveEnrolment(strapi, admin.id, input);
        assertApprovalShape(result);
        assert.equal(result.data.enrolmentStatus, "APPROVED");
        assert.equal(await strapi.db.query(USER).count({}), 2);
        assert.equal(await strapi.db.query(PROFILE).count({ where: { enrolmentSource: "ENROL" } }), 2);
        assert.equal(await strapi.db.query(EVENT).count({}), 2);
        const persisted = await strapi.db.query(LEAD).findOne({ where: { id: lead.id }, populate: ["provisionedUser"] });
        assert.equal(persisted.enrolmentStatus, "APPROVED");
        assert.equal(persisted.provisionedUser.documentId, result.data.provisionedUser.documentId);
        const before = await snapshot();
        assert.deepEqual(await approval().approveEnrolment(strapi, admin.id, input), withoutSetup(result));
        assert.equal(calls, 2);
        assert.deepEqual(await snapshot(), before);
      });
      await t.test("ordinary writes cannot reuse the completed transition", async () => {
        const before = await snapshot();
        await assert.rejects(strapi.documents(LEAD).update({ documentId: lead.documentId, data: { enrolmentStatus: "APPROVED" } }), /LMS_ENROLMENT_TRANSITION_FORBIDDEN/);
        await assert.rejects(strapi.db.query(LEAD).update({ where: { id: lead.id }, data: { enrolmentStatus: "APPROVED" } }), { code: "LMS_ENROLMENT_TRANSITION_FORBIDDEN" });
        assert.deepEqual(await snapshot(), before);
      });
    } finally { restore(); }
  } finally { await runtime.close(); }
});

test("approval admission and transaction failures leave all application rows unchanged", async t => {
  const runtime = await bootLmsEndpointRuntime("approval_refusals");
  const { strapi } = runtime;
  try {
    const token = await adminSession(strapi, true);
    const deniedToken = await adminSession(strapi, false);
    const lead = await strapi.documents(LEAD).create({ data: {
      firstName: "Pending", lastName: "Learner", contactEmail: "pending@example.test", enrolmentStatus: "PENDING",
    } });
    const student = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"));
    const tutor = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"));
    const uids = Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::"));
    const snapshot = async () => Promise.all(uids.map(async uid => [uid,
      await strapi.db.query(uid as never).findMany({ orderBy: { id: "asc" }, populate: true }),
    ]));
    const send = (bearer?: string, id = lead.documentId, prefix = "", body: unknown = { data: {} }) =>
      runtime.request(`${prefix}/lms/enrolments/${id}/approve`, { method: "POST",
        headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let calls = 0;
    let providerCalls = 0;
    const fetchBefore = globalThis.fetch;
    globalThis.fetch = async () => { providerCalls++; throw new Error("Unexpected provider request"); };
    const restore = approval().setEnrolmentProvisionerForTests(strapi, async () => { calls++; throw new Error("Unexpected provisioning"); });
    try {
      for (const [name, bearer, status, prefix] of [
        ["no admin session", undefined, 401, ""],
        ["admin without action", deniedToken, 403, ""],
        ["Student bearer", student, 401, ""],
        ["Tutor bearer", tutor, 401, ""],
        // Not served under the content API: it answers exactly as an unrouted content API path does.
        ["content API path", token, 0, "/api"],
      ] as const) await t.test(name, async () => {
        const before = await snapshot();
        const response = await send(bearer, lead.documentId, prefix);
        const expected = status || (await runtime.request("/api/lms/unrouted/approve", { method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" })).status;
        if (!status) assert.ok([404, 405].includes(expected), String(expected));
        assert.equal(response.status, expected, await response.text());
        assert.deepEqual(await snapshot(), before);
        assert.equal(calls, 0);
        assert.equal(providerCalls, 0);
      });
      await t.test("disabled LMS", async () => {
        const before = await snapshot();
        const enabled = process.env.IDAMBOX_APP_LMS_ENABLED;
        process.env.IDAMBOX_APP_LMS_ENABLED = "false";
        try { assert.equal((await send(token)).status, 403); }
        finally { process.env.IDAMBOX_APP_LMS_ENABLED = enabled; }
        assert.deepEqual(await snapshot(), before);
        assert.equal(calls, 0);
        assert.equal(providerCalls, 0);
      });
      await t.test("unknown lead", async () => {
        const before = await snapshot();
        assert.equal((await send(token, "z".repeat(24))).status, 404);
        assert.deepEqual(await snapshot(), before);
        assert.equal(calls, 0);
        assert.equal(providerCalls, 0);
      });
      await t.test("another stored state conflicts without provisioning", async () => {
        const meta = strapi.db.metadata.get(LEAD);
        const column = (meta.attributes.enrolmentStatus as { columnName: string }).columnName;
        // A legacy-state fixture below the ordinary write guard.
        await strapi.db.getConnection(meta.tableName).where({ id: lead.id }).update({ [column]: "REJECTED" });
        try {
          const before = await snapshot();
          assert.equal((await send(token)).status, 409);
          assert.deepEqual(await snapshot(), before);
          assert.equal(calls, 0);
          assert.equal(providerCalls, 0);
        } finally { await strapi.db.getConnection(meta.tableName).where({ id: lead.id }).update({ [column]: "PENDING" }); }
      });
      await t.test("invalid approval input", async () => {
        const before = await snapshot();
        for (const body of [{}, { data: { provisionedUser: "x" } }, { data: { enrolmentStatus: "APPROVED" } }]) {
          assert.equal((await send(token, lead.documentId, "", body)).status, 400);
        }
        assert.equal((await send(token, "invalid")).status, 400);
        assert.deepEqual(await snapshot(), before);
        assert.equal(calls, 0);
        assert.equal(providerCalls, 0);
      });
      await t.test("ordinary Document Service and database writes still cannot approve", async () => {
        const before = await snapshot();
        await assert.rejects(strapi.documents(LEAD).update({ documentId: lead.documentId, data: { enrolmentStatus: "APPROVED" } }), /LMS_ENROLMENT_TRANSITION_FORBIDDEN/);
        await assert.rejects(strapi.db.query(LEAD).update({ where: { id: lead.id }, data: { enrolmentStatus: "APPROVED" } }), { code: "LMS_ENROLMENT_TRANSITION_FORBIDDEN" });
        assert.deepEqual(await snapshot(), before);
        assert.equal(calls, 0);
        assert.equal(providerCalls, 0);
      });
    } finally { restore(); globalThis.fetch = fetchBefore; }

    await t.test("existing local identity requires explicit admin resolution", async () => {
      await strapi.documents(USER).create({ data: { username: "existing-pending", email: "pending@example.test", displayName: "Existing", accountStatus: "active", protected: false, grantsGeneration: 0 } });
      const before = await snapshot();
      const response = await send(token);
      assert.equal(response.status, 409);
      assert.match(await response.text(), /LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED/);
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("seam failure rolls back a locally created user", async () => {
      const before = await snapshot();
      const restoreFailure = approval().setEnrolmentProvisionerForTests(strapi, async host => {
        calls++;
        await host.documents(USER).create({ data: { username: "rolled-back", email: "rolled-back@example.test",
          displayName: "Rollback", accountStatus: "active", protected: false, grantsGeneration: 0 } });
        throw new Error("Injected provisioning failure");
      });
      try { assert.equal((await send(token)).status, 500); }
      finally { restoreFailure(); }
      assert.equal(calls, 1);
      assert.equal(providerCalls, 0);
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("audit failure rolls back the user, approved status, relation and profile", async () => {
      const before = await snapshot();
      const restoreSuccess = approval().setEnrolmentProvisionerForTests(strapi, async host => {
        calls++;
        return host.documents(USER).create({ data: { username: "audit-rollback", email: "audit-rollback@example.test",
          displayName: "Audit rollback", accountStatus: "active", protected: false, grantsGeneration: 0 } });
      });
      const subscriber = { models: [EVENT], beforeCreate: () => { throw new Error("Injected audit storage failure"); } };
      const unsubscribe = strapi.db.lifecycles.subscribe(subscriber);
      try { assert.equal((await send(token)).status, 500); }
      finally { unsubscribe(); restoreSuccess(); }
      assert.equal(calls, 2);
      assert.equal(providerCalls, 0);
      assert.deepEqual(await snapshot(), before);
    });
  } finally { await runtime.close(); }
});

bothEngines("approval create-only remote identity", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("approval_remote", { dialect });
  const { strapi } = runtime;
  const compiled = <T>(name: string): T => require(path.join(repositoryDir, "apps/backend/dist/src", name));
  const logs: unknown[][] = [];
  const originalError = strapi.log.error;
  strapi.log.error = ((...args: unknown[]) => { logs.push(args); }) as typeof originalError;
  let creates = 0;
  const accounts: Array<{ email: string; username: string }> = [];
  let failure = false;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/protocol/openid-connect/token")) return Response.json({ access_token: "fake-token", expires_in: 300 });
    assert.equal(init?.method, "POST", "create-only must never search, update, reset or delete a remote account");
    assert.equal(String(url), "https://keycloak.example.test/admin/realms/idambox/users");
    const data = JSON.parse(String(init?.body)) as { email: string; username: string; requiredActions: string[]; credentials?: unknown };
    assert.equal(data.username, data.email);
    assert.deepEqual(data.requiredActions, ["UPDATE_PASSWORD"]);
    assert.equal(data.credentials, undefined);
    creates++;
    if (failure) return new Response(null, { status: 503 });
    if (accounts.some(account => account.email === data.email || account.username === data.username)) return new Response(null, { status: 409 });
    accounts.push({ email: data.email, username: data.username });
    return new Response(null, { status: 201, headers: { location: `https://keycloak.example.test/users/subject-${creates}` } });
  };
  try {
    await strapi.documents(USER).create({ data: { username: "remote-local-existing", email: "remote-local-existing@example.test",
      displayName: "Existing person", accountStatus: "active", protected: false, grantsGeneration: 0 } });
    const { registerIdamboxUserProvisioning } = compiled<typeof import("../src/keycloak/register-idambox-user-provisioning")>("keycloak/register-idambox-user-provisioning");
    assert.equal(registerIdamboxUserProvisioning(strapi, {
      IDAMBOX_KEYCLOAK_PROVISIONING: "true", KEYCLOAK_BASE_URL: "https://keycloak.example.test", KEYCLOAK_REALM: "idambox",
      KEYCLOAK_ADMIN_CLIENT_ID: "fake-client", KEYCLOAK_ADMIN_CLIENT_SECRET: "fake-secret",
    }), true);
    const admin = await strapi.db.query("admin::user").create({ data: {
      firstname: "Remote", lastname: "Operator", email: "remote-operator@example.test", isActive: true,
    } });
    const lead = async (name: string) => strapi.documents(LEAD).create({ data: {
      firstName: "Remote", lastName: "Learner", contactEmail: `${name}@example.test`, enrolmentStatus: "PENDING",
    } });
    const approve = (id: string) => approval().approveEnrolment(strapi, admin.id, { params: { enrolmentId: id }, body: { data: {} } });
    const snapshot = () => Promise.all([LEAD, USER, PROFILE, EVENT].map(uid => strapi.db.query(uid).findMany({ orderBy: { id: "asc" }, populate: true })));
    await t.test("remote success links the new subject and repeat never provisions again", async () => {
      const pending = await lead("remote-success");
      const result = await approve(pending.documentId);
      const user = await strapi.documents(USER).findOne({ documentId: result.data.provisionedUser.documentId, populate: { roles: true } });
      assert.equal(user?.externalSubject, "subject-1");
      assert.equal(user?.password, null);
      assert.deepEqual(user?.roles, []);
      assert.deepEqual(await approve(pending.documentId), withoutSetup(result));
      assert.equal(creates, 1);
      assert.equal(await strapi.documents(PROFILE).count({}), 1);
    });
    await t.test("local collision refuses before enabled remote provisioning", async () => {
      const pending = await lead("remote-local-existing");
      const before = await snapshot();
      const calls = creates;
      await assert.rejects(approve(pending.documentId), { status: 409, code: "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED" });
      assert.equal(creates, calls);
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("remote existing email and username conflicts never adopt or write locally", async () => {
      for (const name of ["existing-email", "existing-username"]) {
        const pending = await lead(name);
        accounts.push({ email: name === "existing-email" ? `${name}@example.test` : "another-person@example.test",
          username: name === "existing-username" ? `${name}@example.test` : "another-person" });
        const before = await snapshot();
        const calls = creates;
        await assert.rejects(approve(pending.documentId), { status: 409, code: "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED" });
        assert.equal(creates, calls + 1);
        assert.deepEqual(await snapshot(), before);
      }
    });
    await t.test("remote failure leaves every local row unchanged", async () => {
      const pending = await lead("remote-unavailable");
      const before = await snapshot();
      failure = true;
      try { await assert.rejects(approve(pending.documentId), { name: "KeycloakProvisioningError", status: 503 }); }
      finally { failure = false; }
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("remote success then profile failure logs restricted reconciliation and retry conflicts", async () => {
      const pending = await lead("remote-orphan");
      const before = await snapshot();
      logs.length = 0;
      const subject = `subject-${creates + 1}`;
      const unsubscribe = strapi.db.lifecycles.subscribe({ models: [PROFILE], beforeCreate: () => { throw new Error("PROFILE_STORAGE_UNAVAILABLE"); } });
      try { await assert.rejects(approve(pending.documentId), /PROFILE_STORAGE_UNAVAILABLE/); }
      finally { unsubscribe(); }
      assert.deepEqual(await snapshot(), before);
      assert.deepEqual(logs, [["LMS_ENROLMENT_RECONCILIATION_REQUIRED", { remoteSubject: subject, leadDocumentId: pending.documentId }]]);
      assert.doesNotMatch(JSON.stringify(logs), /remote-orphan|example\.test|Remote|Learner|fake-token|fake-secret/);
      const calls = creates;
      await assert.rejects(approve(pending.documentId), { status: 409, code: "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED" });
      assert.equal(creates, calls + 1);
      assert.deepEqual(await snapshot(), before);
      assert.equal(logs.filter(entry => entry[0] === "LMS_ENROLMENT_RECONCILIATION_REQUIRED").length, 1);
    });
    await t.test("concurrent remote approvals create one user and one profile", async () => {
      const pending = await lead("remote-concurrent");
      const calls = creates;
      const before = await Promise.all([USER, PROFILE, EVENT].map(uid => strapi.db.query(uid).count({})));
      const results = await Promise.all([approve(pending.documentId), approve(pending.documentId)]);
      assert.deepEqual(withoutSetup(results[0]), withoutSetup(results[1]));
      assert.equal(results.filter(result => "passwordSetup" in result.data).length, 1, "only the transition reports the email");
      assert.deepEqual(await approve(pending.documentId), withoutSetup(results[0]));
      assert.equal(creates, calls + 1);
      assert.deepEqual(await Promise.all([USER, PROFILE, EVENT].map(uid => strapi.db.query(uid).count({}))), before.map(count => count + 1));
    });
  } finally { strapi.log.error = originalError; await runtime.close(); }
});

bothEngines("approval production identity boundary", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("approval_identity", { dialect });
  const { strapi } = runtime;
  try {
    const admin = await strapi.db.query("admin::user").create({ data: {
      firstname: "Identity", lastname: "Operator", email: "identity-operator@example.test", isActive: true,
    } });
    const lead = async (name: string) => strapi.documents(LEAD).create({ data: {
      firstName: "Local", lastName: "Learner", contactEmail: `${name}@example.test`, enrolmentStatus: "PENDING",
    } });
    const approve = (id: string) => approval().approveEnrolment(strapi, admin.id, { params: { enrolmentId: id }, body: { data: {} } });
    const snapshot = () => Promise.all([LEAD, USER, PROFILE, EVENT].map(uid => strapi.db.query(uid).findMany({ orderBy: { id: "asc" }, populate: true })));
    await t.test("existing local email or username requires admin resolution without any write", async () => {
      for (const field of ["email", "username"] as const) {
        const pending = await lead(`local-${field}`);
        await strapi.documents(USER).create({ data: {
          username: field === "username" ? `local-${field}@example.test` : "different-username",
          email: field === "email" ? "LOCAL-EMAIL@example.test" : "different@example.test",
          displayName: "Existing person", accountStatus: "active", protected: false, grantsGeneration: 0,
        } });
        const before = await snapshot();
        await assert.rejects(approve(pending.documentId), error => {
          assert.equal((error as { status: number }).status, 409);
          assert.equal((error as { code: string }).code, "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED");
          assert.doesNotMatch(String(error), /example\.test|Existing person/);
          return true;
        });
        assert.deepEqual(await snapshot(), before);
      }
    });
    await t.test("the identity create entry cannot be constructed outside approval", async () => {
      const { runEnrolmentUserCreate } = require(path.join(repositoryDir, "apps/backend/dist/src/iam/identity/write-context")) as typeof import("../src/iam/identity/write-context");
      const before = await snapshot();
      await assert.rejects(runEnrolmentUserCreate(strapi), /IAM_IDENTITY_FORBIDDEN/);
      await assert.rejects(strapi.db.transaction(async () => runEnrolmentUserCreate(strapi)), /IAM_IDENTITY_FORBIDDEN/);
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("concurrent local approvals and duplicate retry create one user, profile and event", async () => {
      const pending = await lead("local-concurrent");
      const before = await Promise.all([USER, PROFILE, EVENT].map(uid => strapi.db.query(uid).count({})));
      const results = await Promise.all([approve(pending.documentId), approve(pending.documentId)]);
      assert.deepEqual(withoutSetup(results[0]), withoutSetup(results[1]));
      assert.equal(results.filter(result => "passwordSetup" in result.data).length, 1, "only the transition reports the email");
      assert.deepEqual(await approve(pending.documentId), withoutSetup(results[0]));
      assert.deepEqual(await Promise.all([USER, PROFILE, EVENT].map(uid => strapi.db.query(uid).count({}))), before.map(count => count + 1));
    });
  } finally { await runtime.close(); }
});

// lms-enrolment-approval-amendment-1, section 2: Keycloak's password-setup email after commit, its outcome, and resend.
bothEngines("approval password-setup email", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("approval_setup", { IDAMBOX_SEED_CSRM: "false", LMS_PUBLIC_URL: "http://localhost:3001" }, { dialect });
  const { strapi } = runtime;
  const compiled = <T>(name: string): T => require(path.join(repositoryDir, "apps/backend/dist/src", name));
  const setup = compiled<typeof import("../src/lms/enrolment/password-setup")>("lms/enrolment/password-setup");
  const keycloak = { IDAMBOX_KEYCLOAK_PROVISIONING: "true", KEYCLOAK_BASE_URL: "https://keycloak.example.test", KEYCLOAK_REALM: "idambox",
    KEYCLOAK_ADMIN_CLIENT_ID: "fake-client", KEYCLOAK_ADMIN_CLIENT_SECRET: "fake-secret" };
  const trap = globalThis.fetch;
  const emails: { url: URL; body: unknown; inTransaction: boolean; status: string | undefined }[] = [];
  let creates = 0, emailStatus = 204;
  const logs: string[] = [];
  const levels = ["info", "warn", "error"] as const;
  const originals = levels.map(level => strapi.log[level]);
  for (const level of levels) {
    const original = strapi.log[level].bind(strapi.log) as (...args: unknown[]) => unknown;
    strapi.log[level] = ((...args: unknown[]) => { logs.push(JSON.stringify(args)); return original(...args); }) as typeof strapi.log[typeof level];
  }
  let now = Date.parse("2026-11-18T10:00:00Z");
  try {
    Object.assign(process.env, keycloak);
    setup.setPasswordSetupClockForTests(() => now);
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      if (url.origin !== "https://keycloak.example.test") return trap(input, init);
      if (url.pathname.endsWith("/protocol/openid-connect/token")) return Response.json({ access_token: "fake-token", expires_in: 300 });
      if (init?.method === "POST" && url.pathname === "/admin/realms/idambox/users") {
        creates++;
        return new Response(null, { status: 201, headers: { location: `https://keycloak.example.test/users/setup-subject-${creates}` } });
      }
      if (init?.method === "PUT" && url.pathname.endsWith("/execute-actions-email")) {
        const subject = decodeURIComponent(url.pathname.split("/").at(-2)!);
        const user = await strapi.db.query(USER).findOne({ where: { externalSubject: subject } }) as { id: number } | null;
        const lead = user ? await strapi.db.query(LEAD).findOne({ where: { provisionedUser: { id: user.id } } }) as { enrolmentStatus?: string } | null : null;
        emails.push({ url, body: JSON.parse(String(init.body)), inTransaction: strapi.db.inTransaction(), status: lead?.enrolmentStatus });
        return new Response(null, { status: emailStatus });
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch;
    const { registerIdamboxUserProvisioning } = compiled<typeof import("../src/keycloak/register-idambox-user-provisioning")>("keycloak/register-idambox-user-provisioning");
    assert.equal(registerIdamboxUserProvisioning(strapi, keycloak), true);
    const admin = await strapi.db.query("admin::user").create({ data: { firstname: "Setup", lastname: "Operator", email: "setup-operator@example.test", isActive: true } });
    const lead = async (name: string, status: "PENDING" = "PENDING") => strapi.documents(LEAD).create({ data: {
      firstName: "Setup", lastName: name, contactEmail: `${name.toLowerCase()}@example.test`, enrolmentStatus: status } });
    const approve = (id: string) => approval().approveEnrolment(strapi, admin.id, { params: { enrolmentId: id }, body: { data: {} } });
    let sentLead = "";
    // The approval's outcome is read from its single log line (the response shape is unchanged; amendment 2).
    const outcomes = () => logs.filter(line => line.includes("lms.enrolment.password_setup_email"))
      .map(line => JSON.parse(JSON.parse(line)[0]) as { enrolmentDocumentId: string; outcome: string; trigger: string });
    const outcomeOf = (id: string) => outcomes().filter(entry => entry.enrolmentDocumentId === id).map(entry => entry.outcome);

    await t.test("approval sends one execute-actions request after commit with the record's query", async () => {
      const pending = await lead("Sent");
      sentLead = pending.documentId;
      const result = await approve(pending.documentId);
      assert.equal(result.data.passwordSetup, "sent");
      validateLmsValue(LMS_SCHEMAS.LmsAdminApproveEnrolmentResponse, result);
      assert.deepEqual(outcomeOf(pending.documentId), ["sent"]);
      assert.equal(emails.length, 1);
      const [email] = emails;
      assert.equal(email.url.pathname, "/admin/realms/idambox/users/setup-subject-1/execute-actions-email");
      assert.deepEqual([...email.url.searchParams], [["client_id", "idambox-lms"], ["redirect_uri", "http://localhost:3001/sign-in"], ["lifespan", "259200"]]);
      assert.deepEqual(email.body, ["UPDATE_PASSWORD"]);
      assert.equal(email.inTransaction, false);
      assert.equal(email.status, "APPROVED");
      const replay = await approve(pending.documentId);
      assert.equal("passwordSetup" in replay.data, false);
      assert.deepEqual(replay, withoutSetup(result));
      assert.deepEqual(outcomeOf(pending.documentId), ["sent"]);
      assert.equal(emails.length, 1);
    });
    await t.test("a failed email leaves the approval committed and reports failed", async () => {
      emailStatus = 500;
      const pending = await lead("Failed");
      const result = await approve(pending.documentId);
      emailStatus = 204;
      assert.equal(result.data.passwordSetup, "failed");
      assert.deepEqual(outcomeOf(pending.documentId), ["failed"]);
      const stored = await strapi.db.query(LEAD).findOne({ where: { documentId: pending.documentId }, populate: ["provisionedUser"] }) as { enrolmentStatus: string; provisionedUser: { documentId: string } };
      assert.equal(stored.enrolmentStatus, "APPROVED");
      assert.ok(await strapi.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: stored.provisionedUser.documentId } } }));
      assert.equal(logs.some(line => line.includes("LMS_ENROLMENT_RECONCILIATION_REQUIRED")), false);
    });
    await t.test("provisioning off reports not-configured and sends nothing", async () => {
      process.env.IDAMBOX_KEYCLOAK_PROVISIONING = "false";
      const before = emails.length;
      const pending = await lead("Unconfigured");
      let result: Awaited<ReturnType<typeof approve>>;
      try { result = await approve(pending.documentId); }
      finally { process.env.IDAMBOX_KEYCLOAK_PROVISIONING = "true"; }
      assert.equal(result.data.passwordSetup, "not-configured");
      assert.deepEqual(outcomeOf(pending.documentId), ["not-configured"]);
      assert.equal(emails.length, before);
    });
    await t.test("refusals, a rolled-back approval and LMS off send nothing", async () => {
      const before = emails.length;
      await assert.rejects(approve("z".repeat(24)), { status: 404 });
      const rejected = await lead("Rejected");
      const meta = strapi.db.metadata.get(LEAD);
      // A legacy-state fixture below the ordinary write guard, as in the refusal tests above.
      await strapi.db.getConnection(meta.tableName).where({ [(meta.attributes.documentId as { columnName: string }).columnName]: rejected.documentId }).update({ [(meta.attributes.enrolmentStatus as { columnName: string }).columnName]: "REJECTED" });
      await assert.rejects(approve(rejected.documentId), { status: 409 });
      const restore = approval().setEnrolmentProvisionerForTests(strapi, async () => { throw new Error("injected provisioning failure"); });
      try { await assert.rejects(approve((await lead("Rollback")).documentId)); } finally { restore(); }
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      try { await assert.rejects(approve((await lead("Disabled")).documentId), { status: 403 }); } finally { process.env.IDAMBOX_APP_LMS_ENABLED = "true"; }
      assert.equal(emails.length, before);
    });
    await t.test("resend: eligibility, the 60-second window and admin authentication", async () => {
      const approver = await adminSession(strapi, true), observer = await adminSession(strapi, false);
      const resend = (id: string, bearer: string | null = approver, body: unknown = { data: {} }) => runtime.request(`/lms/enrolments/${id}/password-setup`, { method: "POST",
        headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const message = async (response: Response) => ((await response.json()) as { error?: { message?: string } }).error?.message;
      const before = emails.length;
      const early = await resend(sentLead);
      assert.equal(early.status, 409);
      assert.equal(await message(early), "A password setup email was sent less than a minute ago. Try again shortly.");
      now += 61_000;
      const ok = await resend(sentLead);
      assert.equal(ok.status, 200, await ok.clone().text());
      assert.deepEqual(await ok.json(), { data: { passwordSetup: "sent" } });
      assert.equal(emails.length, before + 1);
      assert.deepEqual([...emails.at(-1)!.url.searchParams].map(([key]) => key), ["client_id", "redirect_uri", "lifespan"]);
      assert.equal((await resend(sentLead)).status, 409);
      const pending = await lead("StillPending");
      const ineligible = await resend(pending.documentId);
      assert.equal(ineligible.status, 409);
      assert.equal(await message(ineligible), "A password setup email cannot be sent for this enrolment.");
      assert.equal((await resend("y".repeat(24))).status, 404);
      assert.equal((await resend("not-an-id")).status, 400);
      now += 61_000;
      assert.equal((await resend(sentLead, approver, { data: { extra: true } })).status, 400);
      assert.equal((await resend(sentLead, null)).status, 401);
      assert.equal((await resend(sentLead, observer)).status, 403);
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      try { assert.equal((await resend(sentLead)).status, 404); } finally { process.env.IDAMBOX_APP_LMS_ENABLED = "true"; }
      assert.equal(emails.length, before + 1);
    });
    await t.test("log lines name only document ids and outcomes", async () => {
      const setupLines = logs.filter(line => line.includes("lms.enrolment.password_setup_email"));
      assert.ok(setupLines.length >= 3);
      for (const line of logs) for (const secret of ["@example.test", "fake-token", "fake-secret", "setup-subject-"]) {
        if (line.includes("lms.enrolment.password_setup_email")) assert.equal(line.includes(secret), false, `${secret} in ${line}`);
      }
    });
  } finally {
    setup.setPasswordSetupClockForTests(null);
    globalThis.fetch = trap;
    levels.forEach((level, index) => { strapi.log[level] = originals[index] as never; });
    await runtime.close();
  }
});
