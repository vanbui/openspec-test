import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import test from "node:test";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime, createAdminMatrixActors, assertLmsWireSchema } from "./helpers/lms-endpoint-runtime";
import { auditActor } from "./helpers/lms-admin-admission";
import { seedMemberships } from "./helpers/lms-membership-fixture";
import { LMS_ADMIN_RULES } from "../src/lms/scope/predicates";
import { lmsOperationDescriptor } from "../src/lms/scope/operations";
import { validateLmsInput } from "../src/lms/http/schemas";
import { registerTutorAuthorityGuard, withLmsRoleDocumentWrite } from "../src/lms/model/tutor-authority";
const USER = "api::idambox-user.idambox-user", ROLE = "api::role.role", CLASS = "api::lms-class.lms-class", EVENT = "api::lms-event-log.lms-event-log";
const GRANT = "POST:/api/v1/lms/admin/people/{personId}/tutor_role", REVOKE = `${GRANT}/revoke`;
const load = (name: string) => require(path.resolve(__dirname, `../../../dist/src/${name}`));

test("Tutor contract accepts only W/reason, never Role selectors or identity fields", () => {
  for (const op of ["grant", "revoke"]) {
    const valid = { requestId: randomUUID(), expectedUpdatedAt: new Date().toISOString(), reason: "Reviewed Tutor standing." };
    const check = (data: unknown) => validateLmsInput(`lms/admin-${op}-tutor`, { params: { personId: "a".repeat(24) }, body: { data } });
    check(valid);
    for (const extra of [{ roleId: "b".repeat(24) }, { roles: [] }, { accountStatus: "inactive" }, { email: "changed@example.test" }, { reason: "" }, { reason: "x".repeat(501) }]) assert.throws(() => check({ ...valid, ...extra }), { status: 400 });
  }
});

test("Tutor relation guard caches absent and unrelated models and refuses every unmanaged inverse delta", async () => {
  let lookups = 0, forwarded = 0;
  const attrs = { inverse: { target: CLASS, mappedBy: "tutors" } };
  const manager: any = Object.fromEntries(["attachRelations", "updateRelations", "deleteRelations"].map(key => [key, async () => { forwarded++; }]));
  const host: any = { contentTypes: {}, db: { metadata: { has: (uid: string) => { lookups++; return uid === "inverse"; }, get: () => ({ attributes: attrs }) },
    entityManager: manager, lifecycles: { subscribe: () => {} }, inTransaction: () => false,
    query: () => ({ findOne: async () => ({ inverse: [{ id: 1 }] }) }) } };
  registerTutorAuthorityGuard(host, e => e);
  for (let n = 0; n < 3; n++) await manager.updateRelations("plugin::upload.file", 1, {});
  assert.equal(lookups, 1); assert.equal(forwarded, 3);
  for (const value of [null, [], { set: [] }, { connect: [1] }, { disconnect: [1] }]) await assert.rejects(manager.updateRelations("inverse", 1, { inverse: value }), /LMS Roles and class Tutors/);
  await assert.rejects(manager.deleteRelations("inverse", 1), /LMS Roles and class Tutors/);
  assert.equal(lookups, 2);
});

test("Tutor candidate exception is bound to the exact server operation and never widens People reads", async () => {
  const candidate = { id: 1, documentId: "b".repeat(24) };
  const input: any = { operation: GRANT, params: { personId: candidate.documentId }, membership: { userDocumentId: "a".repeat(24) },
    reader: { find: async () => candidate, findFirst: async () => null, findMany: async () => [] } };
  for (const operation of [GRANT, REVOKE]) assert.deepEqual(await LMS_ADMIN_RULES["admin-people"](lmsOperationDescriptor(operation)!, { ...input, operation }), {});
  const read = "GET:/api/v1/lms/admin/people/{personId}";
  assert.equal(await LMS_ADMIN_RULES["admin-people"](lmsOperationDescriptor(read)!, { ...input, operation: read }), null);
});

test("Role boundary keeps internal IAM and superuser Administrator grants, while Content Manager cannot grant Tutor", async () => {
  const tutor = { id: 1, documentId: "t".repeat(24), name: "Tutor", birthright: false, application: { slug: "lms" } };
  const admin = { id: 2, documentId: "d".repeat(24), name: "LMS Administrator", birthright: false, application: { slug: "lms" } };
  const person = { id: 7, documentId: "u".repeat(24), roles: [tutor, admin] };
  let request: any, forwarded = 0;
  const trx = {};
  const manager: any = Object.fromEntries(["attachRelations", "updateRelations", "deleteRelations"].map(key => [key, async () => { forwarded++; }]));
  const host: any = { contentTypes: {}, requestContext: { get: () => request }, db: { inTransaction: () => true, transaction: async () => ({ get: () => trx }),
    metadata: { has: (uid: string) => uid === USER, get: () => ({ attributes: { roles: { target: ROLE } } }) }, entityManager: manager, lifecycles: { subscribe: () => {} },
    query: (uid: string) => ({ findOne: async ({ where }: any) => uid === USER ? person : uid === "admin::user" ? { roles: [{ code: "strapi-super-admin" }] } : [tutor, admin].find(r => r.id === where.id || r.documentId === where.documentId),
      findMany: async ({ where }: any) => [tutor, admin].filter(r => !where.documentId || where.documentId.$in.includes(r.documentId)) }) } };
  registerTutorAuthorityGuard(host, e => e);
  const data = { roles: { disconnect: [tutor.id] } };
  const write = () => manager.updateRelations(USER, person.id, data);
  await withLmsRoleDocumentWrite(host, USER, person.documentId, write, data); assert.equal(forwarded, 1);
  request = { state: {} };
  await assert.rejects(withLmsRoleDocumentWrite(host, USER, person.documentId, write, data), /LMS Roles and class Tutors/);
  request = { state: { user: { id: 100 } } };
  await assert.rejects(withLmsRoleDocumentWrite(host, USER, person.documentId, write, data), /LMS Roles and class Tutors/);
  const administratorChange = { roles: { disconnect: [admin.id] } };
  await withLmsRoleDocumentWrite(host, USER, person.documentId, () => manager.updateRelations(USER, person.id, administratorChange), administratorChange);
  assert.equal(forwarded, 2);
});

bothEngines("administrative Tutor Role, assignment cleanup and persistence guards", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_tutor_role", { dialect });
  const host = runtime.strapi;
  try {
    const service = load("lms/admin/people/tutor-role") as typeof import("../src/lms/admin/people/tutor-role");
    const modules = { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") };
    const create = (uid: string, data: object): Promise<any> => host.documents(uid as never).create({ data } as never) as never;
    const update = (uid: string, documentId: string, data: object): Promise<any> => host.documents(uid as never).update({ documentId, data } as never) as never;
    const lms = await create("api::application.application", { name: "LMS", slug: "lms", applicationStatus: "active" });
    const csrm = await create("api::application.application", { name: "CSRM", slug: "csrm", applicationStatus: "active" });
    const roles: any[] = [];
    for (const name of ["LMS Administrator", "Tutor", "Parent"]) roles.push(await create(ROLE, { name, application: lms.documentId, birthright: false }));
    const otherRole = await create(ROLE, { name: "Security Analyst", application: csrm.documentId, birthright: false });
    const user = (name: string, roleIds: string[] = []): Promise<any> => create(USER, { username: name, email: `${name}@tutor.test`, displayName: name, accountStatus: "active", protected: false, roles: roleIds });
    const one = await user("tutor-admin-one", [roles[0].documentId]);
    const two = await user("tutor-admin-two", roles.map(r => r.documentId));
    const target = await user("tutor-target", [roles[0].documentId, roles[2].documentId, otherRole.documentId]);
    const subject = await create("api::lms-subject.lms-subject", { name: "Tutor subject" });
    const level = await create("api::lms-level.lms-level", { name: "Tutor level", value: 3 });
    const pair = await create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: level.documentId });
    const period = await create("api::lms-academic-period.lms-academic-period", { year: 2026, sequence: 1, periodType: "TERM" });
    const classes: any[] = [];
    for (const name of ["A", "B"]) classes.push(await create(CLASS, { className: `Tutor ${name}`, subjectLevel: pair.documentId, academicPeriod: period.documentId }));
    const actor = (id: string, op: string) => auditActor(host, id, modules, op, undefined, { personId: target.documentId });
    const stored = (id = target.documentId): Promise<any> => host.db.query(USER).findOne({ where: { documentId: id }, populate: ["roles", "identitySource"] });
    const input = async (id = target.documentId) => ({ requestId: randomUUID(), expectedUpdatedAt: new Date((await stored(id)).updatedAt).toISOString(), reason: "Reviewed explicit Tutor standing." });
    const state = async () => ({ users: await host.db.query(USER).findMany({ populate: ["roles", "identitySource"], orderBy: { id: "asc" } }),
      classes: await host.db.query(CLASS).findMany({ populate: ["students", "tutors"], orderBy: { id: "asc" } }), events: await host.db.query(EVENT).findMany({ orderBy: { id: "asc" } }) });
    const assigned = async () => (await host.db.query(CLASS).findMany({ where: { tutors: { documentId: target.documentId } } })).length;
    const assign = () => seedMemberships(host, async () => { for (const cls of classes) await update(CLASS, cls.documentId, { tutors: { connect: [target.documentId] } }); });
    await t.test("both actual Administrator compositions refuse self for both operations before replay/version, and admit another person", async () => {
      for (const admin of [one, two]) {
        for (const op of [GRANT, REVOKE]) {
          const before = await state();
          await assert.rejects(service.changeAdminTutorRole(host, await actor(admin.documentId, op), admin.documentId, await input(admin.documentId)), { code: "SELF_ADMINISTRATION_REFUSED", status: 409 });
          assert.deepEqual(await state(), before);
          await service.changeAdminTutorRole(host, await actor(admin.documentId, op), target.documentId, await input());
        }
      }
    });
    await t.test("additive grant, safe evidence, replay, stale version and changed-body refusal", async () => {
      const before = await stored(), body = await input(), admitted = await actor(one.documentId, GRANT);
      await service.changeAdminTutorRole(host, admitted, target.documentId, body);
      const after = await stored();
      assert.deepEqual(after.roles.map((r: any) => r.documentId).sort(), [...before.roles.map((r: any) => r.documentId), roles[1].documentId].sort());
      for (const key of ["username", "email", "displayName", "accountStatus", "protected", "externalSubject", "identitySource", "sourceExternalId", "sourceIdentityKey"]) assert.deepEqual(after[key], before[key]);
      assert.equal((await service.changeAdminTutorRole(host, admitted, target.documentId, body)).replayed, true);
      await assert.rejects(service.changeAdminTutorRole(host, admitted, target.documentId, { ...body, reason: "Changed reason" }), { code: "REQUEST_REPLAY_CONFLICT" });
      await assert.rejects(service.changeAdminTutorRole(host, admitted, target.documentId, { ...body, requestId: randomUUID() }), { code: "STALE_WRITE" });
      const event = await host.db.query(EVENT).findOne({ where: { correlationId: body.requestId } });
      assert.equal(event.actorRole, "LMS Administrator"); assert.equal(event.targetDocumentId, target.documentId);
      assert.equal(JSON.stringify(event.payload).includes(target.email), false);
    });
    await t.test("per-class event failure rolls back every detach, Role, version and event", async () => {
      await assign(); const before = await state(); let fail = true;
      host.documents.use(async (ctx, next) => { if (fail && ctx.uid === EVENT && ctx.action === "create" && (ctx.params as any).data?.eventType === "CLASS_TUTORS_CHANGED") throw new Error("TEST_CLASS_APPEND_FAILURE"); return next(); });
      try { await assert.rejects(service.changeAdminTutorRole(host, await actor(one.documentId, REVOKE), target.documentId, await input()), /TEST_CLASS_APPEND_FAILURE/); } finally { fail = false; }
      assert.deepEqual(await state(), before);
    });
    await t.test("revoke clears all class links with correlated events; regrant restores no assignments", async () => {
      const body = await input(); const before = await stored();
      const grants = load("platform/effective-grants") as typeof import("../src/platform/effective-grants");
      assert.ok((await grants.admitEffectiveGrants(host as never, { documentId: target.documentId }, "lms"))?.explicitRoles.some(r => r.name === "Tutor"));
      await service.changeAdminTutorRole(host, await actor(one.documentId, REVOKE), target.documentId, body);
      assert.equal(await assigned(), 0);
      assert.equal((await grants.admitEffectiveGrants(host as never, { documentId: target.documentId }, "lms"))?.explicitRoles.some(r => r.name === "Tutor"), false);
      assert.deepEqual((await stored()).roles.map((r: any) => r.documentId).sort(), before.roles.filter((r: any) => r.documentId !== roles[1].documentId).map((r: any) => r.documentId).sort());
      const events = await host.db.query(EVENT).findMany({ where: { correlationId: body.requestId } });
      assert.equal(events.length, 3); assert.equal(events.filter(e => e.eventType === "CLASS_TUTORS_CHANGED").length, 2);
      await service.changeAdminTutorRole(host, await actor(one.documentId, GRANT), target.documentId, await input()); assert.equal(await assigned(), 0);
    });
    await t.test("direct, inverse, bulk and nested operational edits refuse; CSRM Role writes still work", async () => {
      for (const value of [null, [], { set: [] }, { disconnect: [roles[1].id] }]) {
        await assert.rejects(host.db.query(USER).update({ where: { id: target.id }, data: { roles: value } } as never), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
      }
      await assert.rejects(host.db.query(USER).updateMany({ where: { id: target.id }, data: { roles: { disconnect: [roles[1].id] } } } as never));
      for (const value of [null, [], { set: [] }, { disconnect: [target.id] }]) await assert.rejects(host.db.query(ROLE).update({ where: { id: roles[1].id }, data: { idamboxUsers: value } } as never), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
      await assert.rejects(host.db.query(ROLE).create({ data: { name: "Raw inverse bypass", application: lms.id, birthright: false, idamboxUsers: [target.id] } } as never), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
      // A raw write attaches relations inside a transaction it passes only as an option. The guard reads through that
      // transaction: a second connection would wait for SQLite's only one until the pool times out.
      const raw = await host.db.query(USER).create({ data: { username: "raw-csrm", email: "raw-csrm@tutor.test", displayName: "Raw CSRM", accountStatus: "active", protected: false, grantsGeneration: 0, roles: [otherRole.id] } } as never);
      assert.deepEqual((await stored(raw.documentId)).roles.map((r: any) => r.documentId), [otherRole.documentId]);
      await host.db.query(USER).update({ where: { id: raw.id }, data: { roles: [] } } as never);
      assert.deepEqual((await stored(raw.documentId)).roles, []);
      // Something else may have replaced db.transaction with a function bound to the real database (test doubles do).
      // The relation write must still use the open transaction, not ask for a second connection.
      const replaceable = host.db as unknown as { transaction?: unknown };
      replaceable.transaction = host.db.transaction.bind(host.db);
      try { await host.db.query(USER).update({ where: { id: raw.id }, data: { roles: [otherRole.id] } } as never); }
      finally { delete replaceable.transaction; }
      assert.deepEqual((await stored(raw.documentId)).roles.map((r: any) => r.documentId), [otherRole.documentId]);
      await host.db.query(USER).update({ where: { id: raw.id }, data: { roles: [] } } as never);
      const open = await host.db.transaction();
      try {
        const relations = host.db.entityManager as any, options = { transaction: open.get() };
        await assert.rejects(relations.attachRelations(USER, raw.id, { roles: [roles[1].id] }, options), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
        await assert.rejects(relations.updateRelations(USER, target.id, { roles: [] }, options), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
        assert.equal((open.get() as any).isCompleted(), false, "the guard must leave the framework's transaction open");
      } finally { await open.rollback(); }
      assert.deepEqual((await stored(raw.documentId)).roles, []);
      // The other relation guards read on the same path: class references, class membership, sessions, and the
      // enrolment and advisory links (whose absent row is enough to reach the read).
      const rawClass = await host.db.query(CLASS).create({ data: { className: "Raw class", subjectLevel: pair.id, academicPeriod: period.id } } as never);
      await host.db.query(CLASS).update({ where: { id: rawClass.id }, data: { academicPeriod: period.id } } as never);
      await assert.rejects(host.db.query("api::lms-session.lms-session").create({ data: { lmsClass: rawClass.id } } as never), /LMS_SESSION_CHANGE_ACTION_REQUIRED/);
      const link = await host.db.transaction();
      try {
        const relations = host.db.entityManager as any, options = { transaction: link.get() };
        await relations.updateRelations("api::lms-enrolment.lms-enrolment", 999_999, { lmsClass: null }, options);
        await relations.updateRelations("api::lms-writing-submission.lms-writing-submission", 999_999, { aiDraftJob: null }, options);
      } finally { await link.rollback(); }
      await host.db.query(CLASS).delete({ where: { id: rawClass.id } });
      await host.db.query(USER).delete({ where: { id: raw.id } });
      assert.equal(await host.db.query(CLASS).findOne({ where: { id: rawClass.id } }), null);
      for (const value of [null, [], { set: [] }, { connect: [target.documentId] }, { disconnect: [target.documentId] }]) {
        await assert.rejects(update(CLASS, classes[0].documentId, { tutors: value }), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
      }
      await assert.rejects(host.db.query(CLASS).update({ where: { id: classes[0].id }, data: { tutors: { connect: [target.id] } } } as never), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
      const manager = host.db.entityManager as any;
      await assert.rejects(manager.updateRelations(CLASS, classes[0].id, { tutors: { connect: [{ id: target.id }] } }), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
      await update(USER, target.documentId, { roles: { disconnect: [otherRole.documentId] } });
      await update(USER, target.documentId, { roles: { connect: [otherRole.documentId] } });
      // Internal IAM uses the Document Service and keeps Administrator grants possible.
      await update(ROLE, roles[0].documentId, { idamboxUsers: { connect: [target.documentId] } });
    });
    await t.test("inactive, protected, unknown and source-owned targets remain refused with no event", async () => {
      const inactive = await user("tutor-inactive"); await update(USER, inactive.documentId, { accountStatus: "inactive" });
      const protectedUser = await user("tutor-protected");
      await load("iam/identity/write-context").runManualProtection(host, protectedUser.documentId, true);
      const iam = await create("api::application.application", { name: "IAM", slug: "iam", applicationStatus: "active" });
      const provisioning = await create("api::function.function", { name: "Identity Provisioning", application: iam.documentId });
      await create(ROLE, { name: "Identity Provisioning", application: iam.documentId, birthright: false, functions: [provisioning.documentId] });
      const source = await load("iam/identity/source-registration").registerIdentitySource(host, { name: "Tutor source", username: "tutor-source-service", email: "tutor-service@tutor.test", displayName: "Tutor service" });
      const principal = await load("iam/identity/source-principal").resolveSourcePrincipal(host, source.documentId); assert.ok(principal);
      const sourced = await load("iam/identity/write-context").runSourceMutation(host, principal, "create", undefined, () => create(USER, { username: "tutor-source-user", email: "tutor-source-user@tutor.test", displayName: "Source user", accountStatus: "active", protected: false, roles: [], identitySource: source.documentId, sourceExternalId: "tutor-source-user" }));
      for (const target of [inactive, protectedUser, sourced, source.serviceUser]) for (const op of [GRANT, REVOKE]) {
        const before = await state(); await assert.rejects(service.changeAdminTutorRole(host, await actor(one.documentId, op), target.documentId, await input(target.documentId)), { code: "PERSON_INELIGIBLE" }); assert.deepEqual(await state(), before);
      }
      await assert.rejects(service.changeAdminTutorRole(host, await actor(one.documentId, GRANT), "z".repeat(24), await input()), { status: 404 });
    });
    await t.test("parallel same-request revoke replays once and competing versions have one winner", async () => {
      await assign(); const admitted = await actor(one.documentId, REVOKE), body = await input();
      const result = await Promise.all([1, 2, 3].map(() => service.changeAdminTutorRole(host, admitted, target.documentId, body)));
      assert.equal(result.filter(r => !r.replayed).length, 1); assert.equal(await assigned(), 0);
      const next = await input();
      const race = await Promise.allSettled([one, two].map(async admin => service.changeAdminTutorRole(host, await actor(admin.documentId, GRANT), target.documentId, { ...next, requestId: randomUUID() })));
      assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
      assert.equal((race.find(r => r.status === "rejected") as PromiseRejectedResult).reason.code, "STALE_WRITE");
    });
    await t.test("parallel revoke and unmanaged assignment cannot leave access behind", async () => {
      const body = await input();
      const result = await Promise.allSettled([service.changeAdminTutorRole(host, await actor(one.documentId, REVOKE), target.documentId, body), update(CLASS, classes[0].documentId, { tutors: { connect: [target.documentId] } })]);
      assert.equal(result[0].status, "fulfilled"); assert.equal(result[1].status, "rejected"); assert.equal(await assigned(), 0);
    });
  } finally { await runtime.close(); }
});

test("Tutor HTTP routes use exact grants, safe Person DTOs and closed input", async () => {
  const runtime = await bootLmsEndpointRuntime("admin_tutor_http"); const host = runtime.strapi;
  try {
    const actors = await createAdminMatrixActors(runtime);
    const target = await host.documents(USER).create({ data: { username: "tutor-http-target", email: "tutor-http-target@example.test", displayName: "Tutor HTTP", accountStatus: "active", protected: false } as never });
    const current = () => host.db.query(USER).findOne({ where: { documentId: target.documentId } });
    const body = async () => ({ requestId: randomUUID(), expectedUpdatedAt: new Date((await current()).updatedAt).toISOString(), reason: "HTTP reviewed Tutor standing." });
    const post = (suffix: string, id: string, data: unknown, token?: string) => runtime.request(`/api/v1/lms/admin/people/${id}/tutor_role${suffix}`, { method: "POST", headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" }, body: JSON.stringify({ data }) });
    for (const suffix of ["", "/revoke"]) {
      assert.equal((await post(suffix, target.documentId, await body())).status, 401);
      for (const token of [actors.tokens.parentOnly, actors.tokens.sourcePrincipal, actors.tokens.copiedAdmin, actors.tokens.administratorCsrm]) assert.equal((await post(suffix, target.documentId, await body(), token)).status, 403);
      const token = actors.tokens.administratorOne;
      for (const [admin, selfToken] of [[actors.one, token], [actors.two, actors.tokens.administratorTwo]] as const) {
        const self = await host.db.query(USER).findOne({ where: { documentId: admin.documentId } });
        assert.equal((await post(suffix, admin.documentId, { ...await body(), expectedUpdatedAt: new Date(self.updatedAt).toISOString() }, selfToken)).status, 409);
      }
      const fn = await host.db.query("api::function.function").findOne({ where: { name: "People", application: { slug: "lms" } }, populate: ["functionApis"] });
      assert.ok(fn);
      const all = fn.functionApis.map((api: any) => api.documentId);
      const narrowed = fn.functionApis.filter((api: any) => api.url !== (suffix ? REVOKE : GRANT)).map((api: any) => api.documentId);
      assert.equal(narrowed.length, all.length - 1);
      await host.documents("api::function.function").update({ documentId: fn.documentId, data: { functionApis: narrowed } } as never);
      try { assert.equal((await post(suffix, target.documentId, await body(), token)).status, 403); }
      finally { await host.documents("api::function.function").update({ documentId: fn.documentId, data: { functionApis: all } } as never); }
      assert.equal((await post(suffix, target.documentId, { ...await body(), roles: [] }, token)).status, 400);
      assert.equal((await post(suffix, "z".repeat(24), await body(), token)).status, 404);
      const response = await post(suffix, target.documentId, await body(), token); assert.equal(response.status, 200);
      const value = await response.json(); assertLmsWireSchema({ $ref: `#/components/schemas/LmsAdminPortal${suffix ? "Revoke" : "Grant"}TutorResponse` }, value);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      for (const field of ["externalSubject", "sourceIdentityKey", "grantsGeneration", "password"]) assert.equal(JSON.stringify(value).includes(field), false);
    }
  } finally { await runtime.close(); }
});

test("Tutor HTTP refuses LMS disabled in its own boot", async () => {
  const runtime = await bootLmsEndpointRuntime("admin_tutor_disabled", { IDAMBOX_APP_LMS_ENABLED: "false" });
  try {
    const actors = await createAdminMatrixActors(runtime);
    for (const suffix of ["", "/revoke"]) {
      const response = await runtime.request(`/api/v1/lms/admin/people/${actors.one.documentId}/tutor_role${suffix}`, { method: "POST", headers: { authorization: `Bearer ${actors.tokens.administratorOne}`, "content-type": "application/json" }, body: JSON.stringify({ data: { requestId: randomUUID(), expectedUpdatedAt: new Date().toISOString(), reason: "Disabled LMS" } }) });
      assert.equal(response.status, 403);
    }
  } finally { await runtime.close(); }
});

test("Tutor Role definition guard subscribes from schemas before metadata loads and rejects raw reclassification", async () => {
  const app = { documentId: "a".repeat(24), slug: "lms" };
  const role = { id: 1, documentId: "r".repeat(24), name: "Tutor", birthright: false, application: app, idamboxUsers: [{ documentId: "u".repeat(24) }] };
  let subscription: any, ready = false;
  const host: any = { contentTypes: { [ROLE]: { attributes: { name: { type: "string" }, birthright: { type: "boolean" }, application: { target: "api::application.application" }, idamboxUsers: { target: USER } } } },
    db: { inTransaction: () => false, entityManager: {}, metadata: { has: () => { assert.equal(ready, true); return false; }, get: () => { throw new Error("No registration-time metadata"); } },
      lifecycles: { subscribe: (value: any) => { subscription = value; } }, query: (uid: string) => ({
        findMany: async () => [role], findOne: async () => uid === ROLE ? role : uid === "api::application.application" ? app : null,
      }) } };
  registerTutorAuthorityGuard(host, error => error);
  assert.deepEqual(subscription.models, [ROLE]); ready = true;
  for (const data of [{ name: "Reclassified" }, { birthright: true }, { application: null }]) {
    await assert.rejects(subscription.beforeUpdate({ action: "beforeUpdate", model: { uid: ROLE }, params: { where: { id: role.id }, data } }), { code: "LMS_OPERATIONAL_WRITE_FORBIDDEN" });
  }
  role.idamboxUsers = [];
  await assert.rejects(subscription.beforeUpdate({ action: "beforeUpdate", model: { uid: ROLE }, params: { where: { id: role.id }, data: { birthright: true } } }), { code: "LMS_OPERATIONAL_WRITE_FORBIDDEN" });
  await subscription.beforeUpdate({ action: "beforeUpdate", model: { uid: ROLE }, params: { where: { id: role.id }, data: { name: "Tutor", birthright: false } } });
});
