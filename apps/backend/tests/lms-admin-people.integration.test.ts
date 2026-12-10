import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import test from "node:test";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { bootLmsEndpointRuntime, createAdminMatrixActors, assertLmsWireSchema } from "./helpers/lms-endpoint-runtime";
import { auditActor } from "./helpers/lms-admin-admission";
import type { ProfileInput } from "../src/lms/admin/people/profile";
import { validateLmsInput } from "../src/lms/http/schemas";

const USER = "api::idambox-user.idambox-user", PROFILE = "api::lms-learner-profile.lms-learner-profile", EVENT = "api::lms-event-log.lms-event-log";
const UPDATE = "PUT:/api/v1/lms/admin/people/{personId}/learner_profile";
const LIST = "GET:/api/v1/lms/admin/people";
const load = (name: string) => require(path.resolve(__dirname, `../../../dist/src/${name}`));

test("profile contract rejects identity, unknown fields, invalid dates/enums and oversized fields", () => {
  const body = (profile: object) => validateLmsInput("lms/admin-update-learner-profile", { params: { personId: "a".repeat(24) }, body: { data: { expectedUpdatedAt: "2026-12-08T00:00:00Z", requestId: randomUUID(), profile } } });
  for (const profile of [{ email: "other@example.test" }, { roles: [] }, { points: 99 }, { enrolmentSource: "ENROL" }, { idamboxUser: "b".repeat(24) },
    { contactPhone: "x".repeat(41) }, { guardianName: "x".repeat(121) }, { guardianPhone: "x".repeat(41) }, { guardianEmail: "bad" },
    { guardianEmail: "x".repeat(250) + "@test.test" }, { homeAddress: "x".repeat(501) }, { daySchool: "x".repeat(121) },
    { dateOfBirth: "2026-02-30" }, { gender: "OTHER" }, { daySchoolLevel: "Y13" }]) assert.throws(() => body(profile), { status: 400 });
});

bothEngines("scoped administrative People and atomic profile updates", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_people", { dialect });
  const host = runtime.strapi;
  try {
    const reads = load("lms/admin/people/reads") as typeof import("../src/lms/admin/people/reads");
    const service = load("lms/admin/people/profile") as typeof import("../src/lms/admin/people/profile");
    const modules = { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") };
    const create = (uid: string, data: object) => host.documents(uid as never).create({ data } as never) as unknown as Promise<any>;
    const user = (name: string, extra: object = {}) => create(USER, { username: name, email: `${name}@people.test`, displayName: "People equal", accountStatus: "active", protected: false, ...extra });
    const lms = await create("api::application.application", { name: "LMS", slug: "lms", applicationStatus: "active" });
    const roles = [];
    for (const name of ["LMS Administrator", "Tutor", "Parent"]) roles.push(await create("api::role.role", { name, application: lms.documentId, birthright: false }));
    const first = await user("people-admin-one", { roles: [roles[0].documentId] });
    const second = await user("people-admin-two", { roles: roles.map(row => row.documentId) });
    const learner = await user("people-learner");
    const candidate = await user("people-candidate");
    const inactive = await user("people-inactive", { accountStatus: "inactive" });
    const campus = await create("api::lms-campus.lms-campus", { name: "People campus", code: "PEOPLE" });
    const campusTwo = await create("api::lms-campus.lms-campus", { name: "People other campus", code: "PEOPLE2" });
    for (const person of [first, second, learner, inactive]) await create(PROFILE, { idamboxUser: person.documentId, campus: campus.documentId, guardianName: "Private guardian", points: 17 });
    const tutor = await user("people-tutor", { roles: [roles[1].documentId] });
    const guardian = await user("people-guardian");
    const family = load("lms/family/links") as typeof import("../src/lms/family/links");
    await family.linkGuardian(host, { student: learner.documentId, guardian: guardian.documentId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Test" });
    const lead = await create("api::lms-enrolment.lms-enrolment", { firstName: "People", lastName: "Applicant", contactEmail: learner.email, campus: campus.documentId });
    const leadBefore = await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: lead.documentId }, populate: ["campus"] });
    const linksBefore = await host.db.query("api::lms-guardian-link.lms-guardian-link").findMany({ populate: ["guardian", "student"] });
    const actorFor = (id: string, operation = UPDATE) => auditActor(host, id, modules, operation, undefined, operation === UPDATE ? { personId: learner.documentId } : undefined);
    const current = () => host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: learner.documentId } }, populate: ["campus", "idamboxUser"] });
    const input = async (profile: ProfileInput["profile"] = { daySchoolLevel: "Y6" }): Promise<ProfileInput> => ({ expectedUpdatedAt: new Date((await current())!.updatedAt).toISOString(), requestId: randomUUID(), profile });
    const events = () => host.db.query(EVENT).count();

    await t.test("LMS eligibility, human-only scope, role/campus/search before count and stable paging", async () => {
      let state: any;
      await auditActor(host, first.documentId, modules, LIST, value => { state = value; });
      const get = (query: object = {}) => reads.servePeopleRead(host, { state, query });
      const page = await get({ pageSize: "1" });
      assert.equal(page.pagination!.total, 6); // four profiles, explicit Tutor, active guardian
      const allIds = [];
      for (let page = 1; page <= 6; page++) allIds.push((await get({ pageSize: "1", page: String(page) })).data[0].documentId);
      assert.deepEqual(allIds, [first, second, learner, inactive, tutor, guardian].map(row => row.documentId).sort());
      assert.equal((await get({ q: candidate.email })).pagination!.total, 0);
      assert.equal((await get({ q: "people-cand", role: "Tutor" })).pagination!.total, 0);
      const exact = await get({ q: ` ${candidate.email.toUpperCase()} `, role: "Tutor" });
      assert.equal(exact.pagination!.total, 1); assert.equal(exact.data[0].documentId, candidate.documentId);
      assert.equal((await get({ q: inactive.email, role: "Tutor" })).pagination!.total, 0);
      assert.equal((await get({ role: "Tutor" })).pagination!.total, 2);
      // Student is the birthright Role with no explicit link: the learner profile makes a person a Student.
      const students = await get({ role: "Student" });
      assert.deepEqual(students.data.map(row => row.documentId).sort(), [first, second, learner, inactive].map(row => row.documentId).sort());
      assert.ok(students.data.every(row => row.lmsRoles.includes("Student")));
      assert.equal((await get({ role: "Student", campusId: campusTwo.documentId })).pagination!.total, 0);
      assert.equal((await get({ q: tutor.email })).data[0].lmsRoles.includes("Student"), false);
      assert.equal((await get({ campusId: campus.documentId })).pagination!.total, 4);
      assert.equal((await get({ campusId: campusTwo.documentId })).pagination!.total, 0);
      assert.equal((await get({ q: candidate.email, role: "Tutor", campusId: campus.documentId })).pagination!.total, 0);
      for (const item of [page, exact]) assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalListPeopleResponse" }, item);
      const detail = await reads.personDetail(host, learner);
      assert.equal(detail.learnerProfile?.guardianName, "Private guardian");
      for (const key of ["password", "externalSubject", "sourceIdentityKey", "roles", "points", "enrolmentSource"]) assert.equal(JSON.stringify(detail).includes(`"${key}"`), false);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalGetPersonResponse" }, { data: detail });
      assert.equal((await reads.personDetail(host, tutor)).learnerProfile, null);
    });

    for (const admin of [first, second]) await t.test(`self refusal for ${admin.username} and corresponding other-person success`, async () => {
      const actor = await actorFor(admin.documentId);
      const self = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: admin.documentId } } });
      const before = await events();
      await assert.rejects(service.updateAdminLearnerProfile(host, actor, admin.documentId, { expectedUpdatedAt: new Date(self!.updatedAt).toISOString(), requestId: randomUUID(), profile: { contactPhone: "forbidden" } }), { code: "SELF_ADMINISTRATION_REFUSED", status: 409 });
      assert.deepEqual(await host.db.query(PROFILE).findOne({ where: { documentId: self!.documentId } }), self);
      assert.equal(await events(), before);
      const body = await input({ contactPhone: `phone-${admin.username}`, guardianEmail: "contact@example.test", campusId: campusTwo.documentId });
      const identityBefore = await host.db.query(USER).findOne({ where: { documentId: learner.documentId }, populate: ["roles", "identitySource"] });
      await service.updateAdminLearnerProfile(host, actor, learner.documentId, body);
      const after = await current(); assert.equal(after!.contactPhone, body.profile.contactPhone); assert.equal(after!.campus.documentId, campusTwo.documentId); assert.equal(after!.points, 17);
      assert.deepEqual(await host.db.query(USER).findOne({ where: { documentId: learner.documentId }, populate: ["roles", "identitySource"] }), identityBefore);
      assert.equal(await events(), before + 1);
      assert.deepEqual(await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: lead.documentId }, populate: ["campus"] }), leadBefore);
      assert.deepEqual(await host.db.query("api::lms-guardian-link.lms-guardian-link").findMany({ populate: ["guardian", "student"] }), linksBefore);
      const replay = await service.updateAdminLearnerProfile(host, actor, learner.documentId, body); assert.equal(replay.replayed, true); assert.equal(await events(), before + 1);
      await assert.rejects(service.updateAdminLearnerProfile(host, actor, learner.documentId, { ...body, profile: { daySchool: "changed digest" } }), { code: "REQUEST_REPLAY_CONFLICT" });
      await assert.rejects(service.updateAdminLearnerProfile(host, actor, learner.documentId, { ...body, requestId: randomUUID() }), { code: "STALE_WRITE" });
      const event = await host.db.query(EVENT).findOne({ where: { eventType: "LEARNER_PROFILE_UPDATED", correlationId: body.requestId } });
      assert.ok(event); assert.equal(event.actorRole, "LMS Administrator"); assert.equal(event.targetDocumentId, after!.documentId);
      const payload = JSON.stringify(event.payload); assert.equal(payload.includes(body.profile.contactPhone!), false); assert.equal(payload.includes("contact@example.test"), false);
    });

    await t.test("empty profile, missing campus, inactive/protected/source-owned target, cross-target replay and append rollback", async () => {
      const actor = await actorFor(first.documentId);
      await assert.rejects(service.updateAdminLearnerProfile(host, actor, learner.documentId, await input({})), { status: 400 });
      await assert.rejects(service.updateAdminLearnerProfile(host, actor, learner.documentId, {} as ProfileInput), { status: 400 });
      await assert.rejects(service.updateAdminLearnerProfile(host, actor, learner.documentId, await input({ campusId: "z".repeat(24) })), { status: 404 });
      const protection = load("iam/identity/write-context") as typeof import("../src/iam/identity/write-context");
      const protectedPerson = await user("people-protected"); await create(PROFILE, { idamboxUser: protectedPerson.documentId });
      await protection.runManualProtection(host, protectedPerson.documentId, true);
      const iam = await create("api::application.application", { name: "IdamBox IAM", slug: "iam", applicationStatus: "active" });
      const provisioning = await create("api::function.function", { name: "Identity Provisioning", application: iam.documentId });
      await create("api::role.role", { name: "Identity Provisioning", application: iam.documentId, birthright: false, functions: [provisioning.documentId] });
      const registration = load("iam/identity/source-registration") as typeof import("../src/iam/identity/source-registration");
      const source = await registration.registerIdentitySource(host, { name: "People source", username: "people-service", email: "people-service@people.test", displayName: "Source service" });
      const principal = await (load("iam/identity/source-principal") as typeof import("../src/iam/identity/source-principal")).resolveSourcePrincipal(host, source.documentId); assert.ok(principal);
      const sourced = await protection.runSourceMutation(host, principal, "create", undefined, () => create(USER, { username: "people-sourced", email: "people-sourced@people.test", displayName: "Sourced", accountStatus: "active", protected: false, roles: [], identitySource: source.documentId, sourceExternalId: "sourced" }));
      await create(PROFILE, { idamboxUser: sourced.documentId });
      for (const target of [inactive, protectedPerson, sourced]) await assert.rejects(service.updateAdminLearnerProfile(host, actor, target.documentId, await input()), { code: "PERSON_INELIGIBLE" });
      let state: any; await auditActor(host, first.documentId, modules, LIST, value => { state = value; });
      for (const target of [protectedPerson, sourced, source.serviceUser]) assert.equal((await reads.servePeopleRead(host, { state, query: { role: "Tutor", q: target.email } })).pagination!.total, 0);
      // A source service with an operational profile is still never a human directory result.
      await create(PROFILE, { idamboxUser: source.serviceUser.documentId });
      assert.equal((await reads.servePeopleRead(host, { state, query: { q: source.serviceUser.email } })).pagination!.total, 0);
      const body = await input(); await service.updateAdminLearnerProfile(host, actor, learner.documentId, body);
      const other = await user("people-other"); const otherProfile = await create(PROFILE, { idamboxUser: other.documentId });
      const otherBefore = await host.db.query(PROFILE).findOne({ where: { documentId: otherProfile.documentId } });
      await assert.rejects(service.updateAdminLearnerProfile(host, actor, other.documentId, body), { code: "REQUEST_REPLAY_CONFLICT" });
      assert.deepEqual(await host.db.query(PROFILE).findOne({ where: { documentId: otherProfile.documentId } }), otherBefore);
      let fail = true;
      host.documents.use(async (ctx, next) => { if (fail && ctx.uid === EVENT && ctx.action === "create") throw new Error("TEST_APPEND_FAILURE"); return next(); });
      const snapshot = await current(), count = await events();
      try { await assert.rejects(service.updateAdminLearnerProfile(host, actor, learner.documentId, await input({ daySchool: "must roll back" })), /TEST_APPEND_FAILURE/); }
      finally { fail = false; }
      assert.deepEqual(await current(), snapshot); assert.equal(await events(), count);
    });

    await t.test("two administrators race a profile version: one commits and one is stale", async () => {
      const actors = [await actorFor(first.documentId), await actorFor(second.documentId)];
      const base = await input(); const count = await events();
      const results = await Promise.allSettled(actors.map((actor, i) => service.updateAdminLearnerProfile(host, actor, learner.documentId, { ...base, requestId: randomUUID(), profile: { daySchool: `race ${i}` } })));
      assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
      const refused = results.find(result => result.status === "rejected") as PromiseRejectedResult;
      assert.equal(refused.reason.code, "STALE_WRITE"); assert.equal(await events(), count + 1);
    });
  } finally { await runtime.close(); }
});

// HTTP proof is host-only; no service-only substitute establishes route/policy behavior.
test("HTTP People reads and profile writes: scoped directory, safe DTOs, strict input and grant isolation", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_people_http");
  const host = runtime.strapi;
  try {
    const learner = await host.db.query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }); assert.ok(learner);
    let profile = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: learner.documentId } } });
    profile ??= await host.documents(PROFILE).create({ data: { idamboxUser: learner.documentId, guardianName: "Legacy guardian" } as never });
    const actors = await createAdminMatrixActors(runtime);
    const candidate = await host.documents(USER).create({ data: { username: "people-http-candidate", email: "people-http-candidate@example.test", displayName: "Candidate outside LMS", accountStatus: "active", protected: false, grantsGeneration: 0 } });
    const get = (url: string, token = actors.tokens.administratorOne) => runtime.request(`/api/v1/lms/admin/people${url}`, { headers: { authorization: `Bearer ${token}` } });
    const put = (id: string, data: unknown, token = actors.tokens.administratorOne) => runtime.request(`/api/v1/lms/admin/people/${id}/learner_profile`, { method: "PUT", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ data }) });
    for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
      const response = await get(`/${learner.documentId}`, token); assert.equal(response.status, 200, await response.clone().text());
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalGetPersonResponse" }, await response.json());
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      const page = await get("?pageSize=1", token); assert.equal(page.status, 200); assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalListPeopleResponse" }, await page.json());
    }
    for (const query of [`?q=${candidate.email}`, "?q=people-http-cand&role=Tutor"]) assert.equal(((await (await get(query)).json()) as any).pagination.total, 0);
    assert.equal(((await (await get(`?q=${candidate.email!.toUpperCase()}&role=Tutor`)).json()) as any).pagination.total, 1);
    for (const id of ["bad", "z".repeat(24), candidate.documentId]) assert.equal((await get(`/${id}`)).status, 404);
    for (const query of ["?populate=*", "?page=0", "?pageSize=101", "?page=1&page=2", "?role=Admin"]) assert.equal((await get(query)).status, 400);
    const data = { requestId: randomUUID(), expectedUpdatedAt: new Date(profile!.updatedAt).toISOString(), profile: { daySchoolLevel: "Y6" } };
    for (const partial of [{}, { ...data, profile: {} }, { ...data, profile: { roles: [] } }, { ...data, email: "forge@example.test" }]) assert.equal((await put(learner.documentId, partial)).status, 400);
    for (const [admin, token] of [[actors.one, actors.tokens.administratorOne], [actors.two, actors.tokens.administratorTwo]] as const) {
      const self = await host.documents(PROFILE).create({ data: { idamboxUser: admin.documentId } as never });
      const before = await host.db.query(EVENT).count();
      const response = await put(admin.documentId, { ...data, requestId: randomUUID(), expectedUpdatedAt: new Date(String(self.updatedAt)).toISOString() }, token);
      assert.equal(response.status, 409, await response.clone().text()); assert.equal(await host.db.query(EVENT).count(), before);
    }
    const protection = load("iam/identity/write-context") as typeof import("../src/iam/identity/write-context");
    const source = await host.db.query("api::identity-source.identity-source").findOne({ where: { name: "Matrix admin source" } }); assert.ok(source);
    const principal = await (load("iam/identity/source-principal") as typeof import("../src/iam/identity/source-principal")).resolveSourcePrincipal(host, source.documentId); assert.ok(principal);
    const owned = await protection.runSourceMutation(host, principal, "create", undefined, () => host.documents(USER).create({ data: {
      username: "people-http-owned", email: "people-http-owned@example.test", displayName: "Source owned", accountStatus: "active", protected: false,
      // A source-owned create may set only the source's own fields; grantsGeneration is server-owned.
      identitySource: source.documentId, sourceExternalId: "people-owned", roles: [],
    } } as never));
    const protectedTarget = await host.documents(USER).create({ data: { username: "people-http-protected", email: "people-http-protected@example.test",
      displayName: "Protected", accountStatus: "active", protected: false, grantsGeneration: 0 } });
    await protection.runManualProtection(host, protectedTarget.documentId, true);
    const inactiveTarget = await host.documents(USER).create({ data: { username: "people-http-inactive", email: "people-http-inactive@example.test",
      displayName: "Inactive", accountStatus: "inactive", protected: false, grantsGeneration: 0 } });
    for (const target of [owned, protectedTarget, inactiveTarget]) {
      const targetProfile = await host.documents(PROFILE).create({ data: { idamboxUser: target.documentId } as never });
      const before = await host.db.query(EVENT).count();
      const response = await put(target.documentId, { ...data, requestId: randomUUID(), expectedUpdatedAt: new Date(String(targetProfile.updatedAt)).toISOString() });
      assert.equal(response.status, 409, await response.clone().text()); assert.equal(await host.db.query(EVENT).count(), before);
      assert.equal(((await (await get(`?role=Tutor&q=${target.email}`)).json()) as any).pagination.total, 0);
    }
    const success = await put(learner.documentId, data); assert.equal(success.status, 200, await success.clone().text());
    assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalUpdateLearnerProfileResponse" }, await success.json());
    for (const token of [actors.tokens.parentOnly, actors.tokens.copiedAdmin, actors.tokens.sourcePrincipal, actors.tokens.administratorCsrm]) {
      assert.equal((await get("", token)).status, 403); assert.equal((await put(learner.documentId, data, token)).status, 403);
    }
    const enrolments = await host.db.query("api::function.function").findOne({ where: { name: "Enrolments", application: { slug: "lms" } } }); assert.ok(enrolments);
    await host.documents("api::role.role").update({ documentId: actors.admin.documentId, data: { functions: [enrolments.documentId] } });
    assert.equal((await get("")).status, 403); assert.equal((await get(`/${learner.documentId}`)).status, 403); assert.equal((await put(learner.documentId, data)).status, 403);
  } finally { await runtime.close(); }
});

test("HTTP People operations are refused on a separate LMS-disabled boot", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_people_disabled", { IDAMBOX_APP_LMS_ENABLED: "false" });
  try {
    const token = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"));
    for (const [method, suffix] of [["GET", ""], ["GET", `/${"a".repeat(24)}`], ["PUT", `/${"a".repeat(24)}/learner_profile`]]) {
      const response = await runtime.request(`/api/v1/lms/admin/people${suffix}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        ...(method === "PUT" ? { body: JSON.stringify({ data: {} }) } : {}) });
      assert.equal(response.status, 403, await response.clone().text());
    }
  } finally { await runtime.close(); }
});
