import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import test from "node:test";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime, createAdminMatrixActors, assertLmsWireSchema } from "./helpers/lms-endpoint-runtime";
import { auditActor } from "./helpers/lms-admin-admission";
import { validateLmsInput } from "../src/lms/http/schemas";
import type { FamilyInput } from "../src/lms/admin/people/family";
const USER = "api::idambox-user.idambox-user", PROFILE = "api::lms-learner-profile.lms-learner-profile";
const LINK = "api::lms-guardian-link.lms-guardian-link", CONSENT = "api::lms-learner-consent.lms-learner-consent", EVENT = "api::lms-event-log.lms-event-log";
const load = (name: string) => require(path.resolve(__dirname, `../../../dist/src/${name}`));
const iso = (row: any) => new Date(row.updatedAt).toISOString();

test("family contract rejects arbitrary identity, actor, evidence and consent fields", () => {
  const data = { expectedUpdatedAt: "2026-12-08T00:00:00Z", requestId: randomUUID(), reason: "Paper form verified", kind: "MEDIA", status: "GIVEN" };
  for (const change of [{ reason: " " }, { reason: "x".repeat(501) }, { via: "PARENT" }, { actorRole: "Parent" }, { recordedBy: "a".repeat(24) }, { kind: "OTHER" }, { status: "NOT_GIVEN" }, { roles: [] }]) {
    assert.throws(() => validateLmsInput("lms/admin-record-consent", { params: { personId: "a".repeat(24) }, body: { data: { ...data, ...change } } }), { status: 400 });
  }
});

bothEngines("administrative family services are locked, atomic and replayable", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_family", { dialect });
  const host = runtime.strapi;
  try {
    const service = load("lms/admin/people/family") as typeof import("../src/lms/admin/people/family");
    const legacy = load("lms/family/links") as typeof import("../src/lms/family/links");
    const modules = { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") };
    const create = (uid: string, data: object) => host.documents(uid as never).create({ data } as never) as unknown as Promise<any>;
    let sequence = 0;
    const user = (extra: object = {}) => { const n = ++sequence; return create(USER, { username: `family-${n}`, email: `family-${n}@example.test`, displayName: `Family ${n}`, accountStatus: "active", protected: false, ...extra }); };
    const app = await create("api::application.application", { name: "LMS", slug: "lms", applicationStatus: "active" });
    const roles: any[] = [];
    for (const name of ["LMS Administrator", "Tutor", "Parent"]) roles.push(await create("api::role.role", { name, application: app.documentId, birthright: false }));
    const otherApp = await create("api::application.application", { name: "Other", slug: "other", applicationStatus: "active" });
    const otherRole = await create("api::role.role", { name: "Other Role", application: otherApp.documentId, birthright: false });
    const admins = [await user({ roles: [roles[0].documentId] }), await user({ roles: roles.map(row => row.documentId) })];
    const learner = async () => { const row = await user(); await create(PROFILE, { idamboxUser: row.documentId }); return row; };
    for (const admin of admins) await create(PROFILE, { idamboxUser: admin.documentId });
    const actor = (admin: any, operation: string) => auditActor(host, admin.documentId, modules, operation, undefined, { [operation === service.REVOKE_GUARDIAN ? "linkId" : "personId"]: "a".repeat(24) });
    const version = async (student: any) => iso(await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: student.documentId } } }));
    const body = async (student: any): Promise<FamilyInput> => ({ requestId: randomUUID(), expectedUpdatedAt: await version(student), reason: "Verified signed paper form" });
    const linkBody = async (student: any, guardian: any) => ({ ...await body(student), guardianEmail: guardian.email.toUpperCase(), relationship: "PARENT" as const });
    const seedLink = (student: any, guardian: any) => legacy.linkGuardian(host, { student: student.documentId, guardian: guardian.documentId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Test" });
    const snapshot = async () => Promise.all([host.db.query(USER).findMany({ populate: ["roles"] }), host.db.query(PROFILE).findMany(), host.db.query(LINK).findMany({ populate: ["student", "guardian"] }), host.db.query(CONSENT).findMany({ populate: ["student", "recordedBy"] }), host.db.query(EVENT).findMany()]);

    for (const admin of admins) for (const party of ["learner", "guardian"]) for (const operation of [service.LINK_GUARDIAN, service.REVOKE_GUARDIAN, service.RECORD_CONSENT]) {
      await t.test(`self ${party} refuses ${operation} for ${admin.username} without any effect`, async () => {
        const student = party === "learner" ? admin : await learner();
        const guardian = party === "guardian" ? admin : await user();
        let id = student.documentId, data: object;
        if (operation !== service.LINK_GUARDIAN) {
          const link = await seedLink(student, guardian);
          if (operation === service.REVOKE_GUARDIAN) id = link.documentId;
          data = operation === service.REVOKE_GUARDIAN ? { ...await body(student), expectedUpdatedAt: iso(link) } : { ...await body(student), kind: "MEDIA", status: "GIVEN" };
        } else data = await linkBody(student, guardian);
        const before = await snapshot();
        await assert.rejects(service.writeAdminFamily(host, await actor(admin, operation), id, data as FamilyInput), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
        assert.deepEqual(await snapshot(), before);
      });
    }
    for (const admin of admins) await t.test(`other-person link, revoke, relink and CENTRE history succeed for ${admin.username}`, async () => {
      const student = await learner(), guardian = await user({ roles: [roles[1].documentId, otherRole.documentId] });
      const a = await actor(admin, service.LINK_GUARDIAN), data = await linkBody(student, guardian);
      const count = await host.db.query(EVENT).count();
      const linked = await service.writeAdminFamily(host, a, student.documentId, data);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalLinkGuardianResponse" }, linked);
      assert.equal(linked.data.links.length, 1);
      assert.equal(await host.db.query(EVENT).count(), count + 1);
      assert.equal((await service.writeAdminFamily(host, a, student.documentId, data)).data.links.length, 1);
      assert.equal(await host.db.query(EVENT).count(), count + 1);
      const stored = await host.db.query(USER).findOne({ where: { documentId: guardian.documentId }, populate: ["roles"] });
      assert.deepEqual(stored!.roles.map((r: any) => r.documentId).sort(), [roles[1], roles[2], otherRole].map(r => r.documentId).sort());
      const original = linked.data.links[0];
      await assert.rejects(service.writeAdminFamily(host, a, student.documentId, { ...data, requestId: randomUUID() }), { code: "STALE_WRITE" });
      await assert.rejects(service.writeAdminFamily(host, a, student.documentId, { ...await linkBody(student, guardian) }), { code: "GUARDIAN_ALREADY_LINKED" });
      await assert.rejects(service.writeAdminFamily(host, a, student.documentId, { ...data, reason: "Changed paper" }), { code: "REQUEST_REPLAY_CONFLICT" });
      const consent = await actor(admin, service.RECORD_CONSENT);
      for (const status of ["GIVEN", "WITHDRAWN"] as const) {
        const result = await service.writeAdminFamily(host, consent, student.documentId, { ...await body(student), kind: "MEDIA", status });
        assert.equal(result.data.consents.find(row => row.kind === "MEDIA")!.recordedVia, "CENTRE");
        assert.equal(result.data.consents.find(row => row.kind === "MEDIA")!.status, status);
      }
      const revoke = await actor(admin, service.REVOKE_GUARDIAN), revokeBody = { ...await body(student), expectedUpdatedAt: original.updatedAt };
      const revoked = await service.writeAdminFamily(host, revoke, original.documentId, revokeBody);
      assert.equal(revoked.data.links[0].status, "REVOKED");
      await service.writeAdminFamily(host, revoke, original.documentId, revokeBody);
      await assert.rejects(service.writeAdminFamily(host, revoke, original.documentId, { ...revokeBody, requestId: randomUUID() }), { code: "STALE_WRITE" });
      const reconnected = await service.writeAdminFamily(host, a, student.documentId, await linkBody(student, guardian));
      assert.equal(reconnected.data.links.length, 2);
      const active = reconnected.data.links.find(row => row.status === "ACTIVE")!;
      assert.notEqual(active.documentId, original.documentId);
      const evidence = await host.db.query(EVENT).findMany({ where: { userDocumentId: student.documentId, schemaVersion: 2 } });
      assert.ok(evidence.every(row => row.actorRole === "LMS Administrator" && row.reason === data.reason && row.correlationId));
      assert.equal(evidence.filter(row => row.eventType === "CONSENT_RECORDED").length, 2);
      await host.documents(USER).update({ documentId: guardian.documentId, data: { accountStatus: "inactive" } });
      const beforeRetry = await snapshot();
      await assert.rejects(service.writeAdminFamily(host, a, student.documentId, data), { code: "PERSON_INELIGIBLE" });
      assert.deepEqual(await snapshot(), beforeRetry);
      assert.equal(JSON.stringify(reconnected).includes("sourceIdentityKey"), false);
    });

    await t.test("family opens use hourly dedupe and an admitted actor alone cannot defer the legacy event", async () => {
      const student = await learner(), guardian = await user();
      let state: any;
      await auditActor(host, admins[0].documentId, modules, service.FAMILY, value => { state = value; }, { personId: student.documentId });
      const ctx = { state, params: { personId: student.documentId } };
      const count = await host.db.query(EVENT).count({ where: { eventType: "LEARNER_RECORD_OPENED", userDocumentId: student.documentId } });
      for (let index = 0; index < 2; index++) {
        const family = await service.serveAdminFamily(host, ctx);
        assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalGetFamilyResponse" }, family);
      }
      assert.equal(await host.db.query(EVENT).count({ where: { eventType: "LEARNER_RECORD_OPENED", userDocumentId: student.documentId } }), count + 1);
      const before = await snapshot();
      await assert.rejects(legacy.linkGuardian(host, { student: student.documentId, guardian: guardian.documentId, relationship: "PARENT", source: "CENTRE",
        actorDocumentId: admins[0].documentId, actorRole: "LMS Administrator", adminRequest: await actor(admins[0], service.LINK_GUARDIAN) }), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
      assert.deepEqual(await snapshot(), before);
    });

    await t.test("uniform unknown/inactive/protected/source/service conflicts, student=guardian and stale consent", async () => {
      const student = await learner(), a = await actor(admins[0], service.LINK_GUARDIAN);
      const protection = load("iam/identity/write-context") as typeof import("../src/iam/identity/write-context");
      const iam = await create("api::application.application", { name: "IdamBox IAM", slug: "iam", applicationStatus: "active" });
      const provisioning = await create("api::function.function", { name: "Identity Provisioning", application: iam.documentId });
      await create("api::role.role", { name: "Identity Provisioning", application: iam.documentId, birthright: false, functions: [provisioning.documentId] });
      const source = await load("iam/identity/source-registration").registerIdentitySource(host, { name: "Family source", username: "family-service", email: "family-service@example.test", displayName: "Family service" });
      const principal = await load("iam/identity/source-principal").resolveSourcePrincipal(host, source.documentId); assert.ok(principal);
      const owned = await protection.runSourceMutation(host, principal, "create", undefined, () => create(USER, { username: "family-owned", email: "family-owned@example.test", displayName: "Owned", accountStatus: "active", protected: false, identitySource: source.documentId, sourceExternalId: "family-owned" }));
      const protectedUser = await user();
      await protection.runManualProtection(host, protectedUser.documentId, true);
      const sourceService = source.serviceUser;
      for (const target of [{ email: "missing@example.test" }, await user({ accountStatus: "inactive" }), protectedUser, owned, sourceService, student]) {
        const before = await snapshot();
        await assert.rejects(service.writeAdminFamily(host, a, student.documentId, await linkBody(student, target)), { status: 409, code: "PERSON_INELIGIBLE" });
        assert.deepEqual(await snapshot(), before);
      }
      const stale = { ...await body(student), kind: "MEDIA" as const, status: "GIVEN" as const };
      await service.writeAdminFamily(host, await actor(admins[0], service.RECORD_CONSENT), student.documentId, stale);
      await assert.rejects(service.writeAdminFamily(host, await actor(admins[1], service.RECORD_CONSENT), student.documentId, { ...stale, requestId: randomUUID(), status: "WITHDRAWN" }), { code: "STALE_WRITE" });
    });

    await t.test("legacy consent invalidates portal W; fresh same-status paper verification records CENTRE", async () => {
      const student = await learner();
      const data = { ...await body(student), kind: "MEDIA" as const, status: "GIVEN" as const };
      const consent = load("lms/family/consents") as typeof import("../src/lms/family/consents");
      await consent.recordConsent(host, { student: student.documentId, kind: "MEDIA", status: "GIVEN", via: "PARENT", actorDocumentId: null, actorRole: "Test" });
      assert.notEqual(await version(student), data.expectedUpdatedAt);
      const a = await actor(admins[0], service.RECORD_CONSENT);
      await assert.rejects(service.writeAdminFamily(host, a, student.documentId, data), { code: "STALE_WRITE" });
      const recorded = await service.writeAdminFamily(host, a, student.documentId, { ...data, ...await body(student) });
      assert.equal(recorded.data.consents.find(row => row.kind === "MEDIA")!.recordedVia, "CENTRE");
      const stored = await host.db.query(CONSENT).findOne({ where: { student: { documentId: student.documentId }, kind: "MEDIA" }, populate: ["recordedBy"] });
      assert.equal((stored!.recordedBy as any).documentId, admins[0].documentId);
    });

    await t.test("append failure rolls back Parent grant, link, consent and revoke", async () => {
      const student = await learner(), guardian = await user(), existing = await seedLink(student, await user());
      for (const operation of [service.LINK_GUARDIAN, service.REVOKE_GUARDIAN, service.RECORD_CONSENT]) {
        const a = await actor(admins[0], operation), before = await snapshot();
        const repository = host.db.query(EVENT), original = repository.create;
        repository.create = async () => { throw new Error("forced-family-append-failure"); };
        try {
          const data = operation === service.LINK_GUARDIAN ? await linkBody(student, guardian) : operation === service.REVOKE_GUARDIAN ? { ...await body(student), expectedUpdatedAt: iso(existing) } : { ...await body(student), kind: "MEDIA" as const, status: "GIVEN" as const };
          await assert.rejects(service.writeAdminFamily(host, a, operation === service.REVOKE_GUARDIAN ? existing.documentId : student.documentId, data), /forced-family-append-failure/);
        } finally { repository.create = original; }
        assert.deepEqual(await snapshot(), before);
      }
    });

    await t.test("parallel cross-actor link/consent/revoke uses one learner version; same-request replay appends once", async () => {
      const student = await learner(), guardian = await user();
      const data = await linkBody(student, guardian);
      const actors = await Promise.all(admins.map(admin => actor(admin, service.LINK_GUARDIAN)));
      const linked = await Promise.allSettled(actors.map(a => service.writeAdminFamily(host, a, student.documentId, { ...data, requestId: randomUUID() })));
      assert.equal(linked.filter(row => row.status === "fulfilled").length, 1);
      const consentData = { ...await body(student), kind: "COMMUNICATION" as const, status: "GIVEN" as const };
      const consentActors = await Promise.all(admins.map(admin => actor(admin, service.RECORD_CONSENT)));
      const consentResults = await Promise.allSettled(consentActors.map(a => service.writeAdminFamily(host, a, student.documentId, { ...consentData, requestId: randomUUID() })));
      assert.equal(consentResults.filter(row => row.status === "fulfilled").length, 1);
      const current = (await service.adminFamily(host, student.documentId)).links[0];
      const revokeData = { ...await body(student), expectedUpdatedAt: current.updatedAt };
      const revokeActor = await actor(admins[0], service.REVOKE_GUARDIAN);
      const count = await host.db.query(EVENT).count();
      await Promise.all([1, 2, 3].map(() => service.writeAdminFamily(host, revokeActor, current.documentId, revokeData)));
      assert.equal(await host.db.query(EVENT).count(), count + 1);
      assert.equal((await service.adminFamily(host, student.documentId)).links[0].status, "REVOKED");
      const freshGuardian = await user();
      const relink = await service.writeAdminFamily(host, actors[0], student.documentId, await linkBody(student, freshGuardian));
      const fresh = relink.data.links.find(row => row.status === "ACTIVE")!;
      const mixedVersion = await body(student);
      const mixed = await Promise.allSettled([
        service.writeAdminFamily(host, revokeActor, fresh.documentId, { ...mixedVersion, expectedUpdatedAt: fresh.updatedAt }),
        service.writeAdminFamily(host, consentActors[1], student.documentId, { ...mixedVersion, requestId: randomUUID(), kind: "MEDIA", status: "GIVEN" }),
        service.writeAdminFamily(host, actors[1], student.documentId, { ...mixedVersion, requestId: randomUUID(), guardianEmail: guardian.email, relationship: "PARENT" }),
      ]);
      assert.equal(mixed[0].status, "fulfilled");
      for (const result of mixed) if (result.status === "rejected") assert.equal(result.reason.code, "STALE_WRITE");
      const final = await service.adminFamily(host, student.documentId);
      assert.equal(final.links.find(row => row.documentId === fresh.documentId)!.status, "REVOKED");
      assert.ok(final.links.filter(row => row.guardian.documentId === guardian.documentId && row.status === "ACTIVE").length <= 1);
    });
  } finally { await runtime.close(); }
});

// These real HTTP cases require the host; static compilation is not route acceptance.
test("HTTP Admin family safe reads, writes, stale child access and exact grants", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_family_http"), host = runtime.strapi;
  try {
    const actors = await createAdminMatrixActors(runtime);
    const student = await host.db.query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }); assert.ok(student);
    const currentProfile = async () => host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: student.documentId } } });
    if (!await currentProfile()) await host.documents(PROFILE).create({ data: { idamboxUser: student.documentId } as never });
    const guardian = await host.documents(USER).create({ data: { username: "family-http-guardian", email: "family-http-guardian@example.test", displayName: "Family guardian", accountStatus: "active", protected: false, externalSubject: "family-http-guardian-subject" } as never });
    const request = (suffix: string, data?: object, token = actors.tokens.administratorOne) => runtime.request(`/api/v1/lms/admin/${suffix}`, { method: data ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(data ? { body: JSON.stringify({ data }) } : {}) });
    const input = async () => ({ expectedUpdatedAt: iso(await currentProfile()), requestId: randomUUID(), reason: "Verified paper family form" });
    for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
      const response = await request(`people/${student.documentId}/family`, undefined, token);
      assert.equal(response.status, 200, await response.clone().text());
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalGetFamilyResponse" }, await response.json());
    }
    const legacy = load("lms/family/links") as typeof import("../src/lms/family/links");
    for (const [admin, token] of [[actors.one, actors.tokens.administratorOne], [actors.two, actors.tokens.administratorTwo]] as const) {
      const storedAdmin = await host.db.query(USER).findOne({ where: { documentId: admin.documentId } }); assert.ok(storedAdmin);
      let ownProfile = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: admin.documentId } } });
      ownProfile ??= await host.documents(PROFILE).create({ data: { idamboxUser: admin.documentId } as never });
      for (const party of ["learner", "guardian"]) {
        const child = party === "learner" ? admin : student, parent = party === "guardian" ? storedAdmin : guardian;
        const linkData = { ...await input(), guardianEmail: parent.email, relationship: "PARENT" };
        const beforeLink = await host.db.query(EVENT).count();
        const refused = await request(`people/${child.documentId}/guardians`, linkData, token);
        assert.equal(refused.status, 409, await refused.clone().text());
        assert.equal((await refused.json() as any).error.details.code, "SELF_ADMINISTRATION_REFUSED");
        assert.equal(await host.db.query(EVENT).count(), beforeLink);
        const existing = await legacy.linkGuardian(host, { student: child.documentId, guardian: parent.documentId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Test" });
        for (const [suffix, data] of [[`guardian_links/${existing.documentId}/revoke`, { ...await input(), expectedUpdatedAt: iso(existing) }],
          [`people/${child.documentId}/consents`, { ...await input(), kind: "MEDIA", status: "GIVEN" }]] as const) {
          const before = await host.db.query(EVENT).count();
          const response = await request(suffix, data, token);
          assert.equal(response.status, 409, await response.clone().text());
          assert.equal((await response.json() as any).error.details.code, "SELF_ADMINISTRATION_REFUSED");
          assert.equal(await host.db.query(EVENT).count(), before);
        }
        // Remove fixture-only links before testing ordinary writes by either administrator.
        await legacy.revokeGuardianLink(host, existing.documentId, { actorDocumentId: null, actorRole: "Test" });
      }
    }
    const linked = await request(`people/${student.documentId}/guardians`, { ...await input(), guardianEmail: guardian.email, relationship: "GUARDIAN" });
    assert.equal(linked.status, 200, await linked.clone().text());
    const family = await linked.json() as any;
    assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalLinkGuardianResponse" }, family);
    const guardianToken = await runtime.token(String(guardian.externalSubject));
    const childUrl = `/api/v1/lms/children/${student.documentId}/consents`;
    assert.equal((await runtime.request(childUrl, { headers: { authorization: `Bearer ${guardianToken}` } })).status, 200);
    const consent = await request(`people/${student.documentId}/consents`, { ...await input(), kind: "MEDIA", status: "GIVEN" });
    assert.equal(consent.status, 200, await consent.clone().text());
    assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalRecordConsentResponse" }, await consent.json());
    const target = family.data.links.find((row: any) => row.guardian.documentId === guardian.documentId);
    const revoked = await request(`guardian_links/${target.documentId}/revoke`, { ...await input(), expectedUpdatedAt: target.updatedAt });
    assert.equal(revoked.status, 200, await revoked.clone().text());
    assert.equal((await runtime.request(childUrl, { headers: { authorization: `Bearer ${guardianToken}` } })).status, 403); // Revoking the last link removes the Parent Role (Phase 20), so the function policy refuses first.
    for (const token of [actors.tokens.parentOnly, actors.tokens.copiedAdmin, actors.tokens.sourcePrincipal, actors.tokens.administratorCsrm]) {
      assert.equal((await request(`people/${student.documentId}/family`, undefined, token)).status, 403);
      assert.equal((await request(`people/${student.documentId}/consents`, { ...await input(), kind: "MEDIA", status: "WITHDRAWN" }, token)).status, 403);
    }
    for (const id of ["malformed", "a".repeat(24)]) assert.equal((await request(`people/${id}/family`)).status, 404);
    assert.equal((await request(`people/${student.documentId}/guardians`, { ...await input(), guardianEmail: "unknown@example.test", relationship: "PARENT" })).status, 409);
    assert.equal((await request(`people/${student.documentId}/consents`, { ...await input(), kind: "MEDIA", status: "GIVEN", via: "PARENT" })).status, 400);
    const enrolments = await host.db.query("api::function.function").findOne({ where: { name: "Enrolments", application: { slug: "lms" } } }); assert.ok(enrolments);
    await host.documents("api::role.role").update({ documentId: actors.admin.documentId, data: { functions: [enrolments.documentId] } });
    assert.equal((await request(`people/${student.documentId}/family`)).status, 403);
    assert.equal((await request(`people/${student.documentId}/consents`, { ...await input(), kind: "MEDIA", status: "GIVEN" })).status, 403);
  } finally { await runtime.close(); }
});

test("HTTP family operations refuse on their own LMS-disabled boot", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_family_disabled", { IDAMBOX_APP_LMS_ENABLED: "false" });
  try {
    const token = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"));
    for (const [method, suffix] of [["GET", `people/${"a".repeat(24)}/family`], ["POST", `people/${"a".repeat(24)}/guardians`], ["POST", `people/${"a".repeat(24)}/consents`], ["POST", `guardian_links/${"a".repeat(24)}/revoke`]]) {
      const response = await runtime.request(`/api/v1/lms/admin/${suffix}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify({ data: {} }) } : {}) });
      assert.equal(response.status, 403);
    }
  } finally { await runtime.close(); }
});
