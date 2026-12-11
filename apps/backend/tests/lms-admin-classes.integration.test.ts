import assert from "node:assert/strict";
import test from "node:test";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import { seedMemberships } from "./helpers/lms-membership-fixture";
import { bootLmsEndpointRuntime, createAdminMatrixActors, assertLmsWireSchema } from "./helpers/lms-endpoint-runtime";
import { classProjection } from "../src/lms/admin/classes/reads";
import { assertClassReferencesMutable } from "../src/lms/model/class";
import { validateLmsInput } from "../src/lms/http/schemas";

const CLASS = "api::lms-class.lms-class", USER = "api::idambox-user.idambox-user", PROFILE = "api::lms-learner-profile.lms-learner-profile";
const schema = (name: string, value: unknown) => assertLmsWireSchema({ $ref: `#/components/schemas/LmsAdminPortal${name}Response` }, value);

test("administrative class reads reject open query shapes and invalid page bounds", () => {
  for (const name of ["list-classes", "get-references", "get-class", "get-roster"]) {
    for (const query of [{ populate: "*" }, { filters: {} }, { sort: "email" }, { page: "0" }, { pageSize: "101" }]) {
      assert.throws(() => validateLmsInput(`lms/admin-${name}`, { params: name === "get-class" || name === "get-roster" ? { classId: "a".repeat(24) } : undefined,
        query: { ...(name === "get-references" ? { kind: "campuses" } : {}), ...query } }), { status: 400 });
    }
  }
});

test("operational class projection strips content, released/unreleased marks, answers and identity fields", () => {
  const relation = { id: 2, documentId: "b".repeat(24), name: "Reference", answers: "PRIVATE_ANSWER_SENTINEL" };
  const tutor = { id: 3, documentId: "c".repeat(24), displayName: "Tutor", email: "tutor@example.test", accountStatus: "active", updatedAt: "2026-12-08T00:00:00.000Z",
    password: "PRIVATE_PASSWORD_SENTINEL", roles: [{ name: "Tutor", birthright: false, application: { slug: "lms" } }] };
  const value = { data: classProjection({ id: 1, documentId: "a".repeat(24), className: "Operational", updatedAt: "2026-12-08T00:00:00.000Z",
    campus: relation, academicPeriod: relation, subjectLevel: relation, tutors: [tutor], students: [{ documentId: "d".repeat(24), email: "PRIVATE_EMAIL_SENTINEL" }],
    modules: [{ title: "PRIVATE_CONTENT_SENTINEL" }], released: "PRIVATE_RELEASED_SENTINEL", unreleased: "PRIVATE_UNRELEASED_SENTINEL", answers: "PRIVATE_ANSWER_SENTINEL",
    zoomLink: "https://meeting.example.test/admin" }, new Set([tutor.documentId])) };
  schema("GetClass", value);
  assert.equal(value.data.studentCount, 1); assert.equal(value.data.zoomLink, "https://meeting.example.test/admin");
  assert.deepEqual(value.data.tutors[0].lmsRoles, ["Student", "Tutor"]);
  assert.equal(JSON.stringify(value).includes("PRIVATE_"), false);
});

bothEngines("safe operational class, reference and current roster reads", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_classes", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const reads = f.load("lms/admin/classes/reads") as typeof import("../src/lms/admin/classes/reads");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const get = async (kind: "list-classes" | "get-references" | "get-class" | "get-roster", query: object = {}, id = f.cls.documentId): Promise<any> => {
    const entity = kind === "get-class" || kind === "get-roster";
    const operation = kind === "get-references" ? "GET:/api/v1/lms/admin/references" : `GET:/api/v1/lms/admin/classes${entity ? "/{classId}" : ""}${kind === "get-roster" ? "/roster" : ""}`;
    let state: any;
    await auditActor(host, f.admin.documentId, modules, operation, value => { state = value; }, entity ? { classId: id } : undefined);
    return reads.serveClassRead(host, { state, params: entity ? { classId: id } : undefined, query }, kind);
  };
  try {
    const campus = await f.create("api::lms-campus.lms-campus", { name: "Second campus", code: "SECOND" });
    const cls = await f.create(CLASS, { className: "Lifecycle class", campus: campus.documentId, subjectLevel: f.subjectLevel.documentId, academicPeriod: f.period.documentId,
      zoomLink: "https://meeting.example.test/admin", description: "Operational description" });
    const empty = await f.create(CLASS, { className: "Empty class", campus: campus.documentId, subjectLevel: f.subjectLevel.documentId, academicPeriod: f.period.documentId });
    const legacyClass = await f.create(CLASS, { className: "No campus", subjectLevel: f.subjectLevel.documentId, academicPeriod: f.period.documentId });
    await t.test("centre filters precede count and pagination; equal names use documentId; exact DTOs", async () => {
      const all = await get("list-classes", { q: "Lifecycle class", pageSize: "1" });
      const next = await get("list-classes", { q: "Lifecycle class", pageSize: "1", page: "2" });
      assert.equal(all.pagination.total, 2); assert.equal(all.pagination.hasMore, true); assert.equal(next.pagination.hasMore, false);
      assert.deepEqual([all.data[0].documentId, next.data[0].documentId], [f.cls.documentId, cls.documentId].sort());
      const filtered = await get("list-classes", { campusId: campus.documentId, academicPeriodId: f.period.documentId, subjectLevelId: f.subjectLevel.documentId, q: "Lifecycle" });
      assert.equal(filtered.pagination.total, 1); assert.equal(filtered.data[0].documentId, cls.documentId);
      assert.equal((await get("list-classes", { q: "No campus" })).pagination.total, 0);
      assert.equal((await get("list-classes", { q: "absent" })).pagination.total, 0);
      assert.equal((await get("list-classes", { page: "99999" })).data.length, 0);
      schema("ListClasses", all); schema("ListClasses", filtered);
      const detail = await get("get-class", {}, cls.documentId); schema("GetClass", detail);
      assert.equal(detail.data.zoomLink, "https://meeting.example.test/admin");
      for (const id of ["z".repeat(24), legacyClass.documentId]) await assert.rejects(get("get-class", {}, id), { status: 404 });
      await assert.rejects(get("list-classes", { campusId: "z".repeat(24) }), { status: 404 });
    });
    await t.test("roster includes current membership only, no guessed legacy id, closed rows and stable paging", async () => {
      const enrolled = await f.waitlist();
      await f.lifecycle.placeAdminEnrolment(host, await f.actor("place"), enrolled.documentId, { ...f.input(enrolled), classId: f.cls.documentId });
      const current = await f.read(enrolled.documentId), learner = current.provisionedUser.documentId;
      const learnerProfile = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: learner } } }); assert.ok(learnerProfile);
      await host.documents(PROFILE).update({ documentId: learnerProfile.documentId, data: { daySchoolLevel: "Y5", guardianName: "PRIVATE_GUARDIAN_SENTINEL" } });
      const legacy = await f.create(USER, { username: "legacy-roster", email: "legacy-roster@example.test", displayName: "Lifecycle learner", accountStatus: "active", protected: false });
      await seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.cls.documentId, data: { students: { connect: [legacy.documentId] } } } as never));
      let result = await get("get-roster"); schema("GetRoster", result);
      assert.equal(result.pagination.total, 2);
      assert.deepEqual(result.data.map((row: any) => row.studentId), [learner, legacy.documentId].sort());
      assert.equal(result.data.find((row: any) => row.studentId === learner).enrolmentId, enrolled.documentId);
      assert.equal(result.data.find((row: any) => row.studentId === learner).yearLevel, "Y5");
      assert.equal(result.data.find((row: any) => row.studentId === legacy.documentId).enrolmentId, null);
      assert.equal(result.data.find((row: any) => row.studentId === legacy.documentId).lifecycleStatus, null);
      assert.equal(JSON.stringify(result).includes("PRIVATE_GUARDIAN_SENTINEL"), false);
      const first = await get("get-roster", { pageSize: "1" }), second = await get("get-roster", { pageSize: "1", page: "2" });
      assert.equal(first.pagination.total, 2); assert.equal(first.pagination.hasMore, true); assert.equal(second.pagination.hasMore, false);
      assert.notEqual(first.data[0].studentId, second.data[0].studentId);
      assert.equal((await get("get-class")).data.studentCount, 2);
      // A second legacy row for the same learner/class/term is deliberately ambiguous. Guards prohibit status patches through the query layer.
      const duplicate = await f.create(f.LEAD, { firstName: "Duplicate", lastName: "Legacy", contactEmail: "duplicate@example.test", campus: f.campus.documentId });
      for (const [field, target] of [["provisionedUser", current.provisionedUser], ["lmsClass", f.cls], ["academicPeriod", f.period]] as const) await f.link(duplicate, field, target);
      await f.inject(f.LEAD, duplicate, { enrolmentStatus: "APPROVED", lifecycleStatus: "ENROLLED" });
      result = await get("get-roster");
      assert.equal(result.data.find((row: any) => row.studentId === learner).enrolmentId, null);
      assert.equal(result.data.find((row: any) => row.studentId === learner).lifecycleStatus, null);
      await f.inject(f.LEAD, duplicate, { lifecycleStatus: "WITHDRAWN" });
      assert.equal((await get("get-roster")).data.find((row: any) => row.studentId === learner).enrolmentId, enrolled.documentId);
      const none = await get("get-roster", {}, empty.documentId); schema("GetRoster", none); assert.equal(none.pagination.total, 0); assert.deepEqual(none.data, []);
      await seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.cls.documentId, data: { students: { disconnect: [learner] } } } as never));
      assert.equal((await get("get-roster")).pagination.total, 1); // historical ENROLLED facts do not create membership
    });
    await t.test("references paginate all kinds; only eligible active explicit Tutors are candidates", async () => {
      const tutor = await f.serviceAdministrator("Administrator Two", "ref-tutor@example.test");
      const inactive = await f.serviceAdministrator("Administrator Two", "ref-inactive@example.test");
      await host.documents(USER).update({ documentId: inactive.documentId, data: { accountStatus: "inactive" } });
      const protectedPerson = await f.serviceAdministrator("Administrator Two", "ref-protected@example.test");
      await f.load("iam/identity/write-context").runManualProtection(host, protectedPerson.documentId, true);
      for (const kind of ["campuses", "academicPeriods", "subjectLevels", "tutors"]) schema("GetReferences", await get("get-references", { kind, pageSize: "1" }));
      const dated = await f.create("api::lms-academic-period.lms-academic-period", { year: 2098, periodType: "TERM", sequence: 1,
        startDate: "2098-01-01T00:00:00.000Z", endDate: "2098-03-01T00:00:00.000Z" });
      const periods = await get("get-references", { kind: "academicPeriods" }); schema("GetReferences", periods);
      for (const id of [dated.documentId, f.period.documentId]) {
        const stored = await host.db.query("api::lms-academic-period.lms-academic-period").findOne({ where: { documentId: id } });
        const row = periods.data.find((row: any) => row.documentId === id);
        assert.ok(row);
        assert.equal(row.startDate, stored.startDate == null ? null : new Date(stored.startDate).toISOString());
        assert.equal(row.endDate, stored.endDate == null ? null : new Date(stored.endDate).toISOString());
      }
      for (const kind of ["campuses", "subjectLevels", "tutors"]) {
        const result = await get("get-references", { kind }); schema("GetReferences", result);
        assert.ok(result.data.length);
        for (const row of result.data) {
          assert.equal(Object.prototype.hasOwnProperty.call(row, "startDate"), false); assert.equal(Object.prototype.hasOwnProperty.call(row, "endDate"), false);
        }
      }
      const roles = await host.db.query("api::role.role").findOne({ where: { name: "Tutor", birthright: false, application: { slug: "lms" } } }); assert.ok(roles);
      // Role names are unique platform-wide, so another application's Role cannot be named Tutor: a non-LMS Role and a person without the explicit Role never grant Tutor standing.
      const app = await f.create("api::application.application", { name: "Other", slug: "other", applicationStatus: "active" });
      const otherTutor = await f.create("api::role.role", { name: "Other application Tutor", application: app.documentId, birthright: false });
      await f.create(USER, { username: "ref-other-app", email: "other-app@example.test", displayName: "Other Tutor", accountStatus: "active", protected: false, roles: [otherTutor.documentId] });
      await f.create(USER, { username: "ref-no-role", email: "no-role@example.test", displayName: "No Role", accountStatus: "active", protected: false });
      await seedMemberships(host, () => host.documents(CLASS).update({ documentId: cls.documentId, data: { tutors: [tutor.documentId] } } as never));
      const detail = await get("get-class", {}, cls.documentId); schema("GetClass", detail);
      assert.deepEqual(detail.data.tutors[0].lmsRoles, ["LMS Administrator", "Parent", "Tutor"]);
      const tutors = await get("get-references", { kind: "tutors" });
      assert.deepEqual(tutors.data.map((row: any) => row.documentId), [tutor.documentId]);
      assert.equal((await get("get-references", { kind: "campuses", q: "Second" })).pagination.total, 1);
      assert.equal((await get("get-references", { kind: "tutors", q: "absent" })).pagination.total, 0);
    });
  } finally { f.restore(); await runtime.close(); }
});

// HTTP proof is host-only in restricted executors. Both Administrator personas use the same centre-wide projection.
test("HTTP class/reference/roster contracts, admission, uniform ids and read-only isolation", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_classes_http");
  const host = runtime.strapi;
  try {
    const actors = await createAdminMatrixActors(runtime);
    const base = await host.db.query(CLASS).findOne({ where: { className: "LMS Development Class A" }, populate: ["academicPeriod", "subjectLevel", "students"] }); assert.ok(base);
    const campus = await host.documents("api::lms-campus.lms-campus").create({ data: { name: "Read second campus", code: "READ2" } });
    const cls = await host.documents(CLASS).create({ data: { className: "Read second campus class", campus: campus.documentId, academicPeriod: base.academicPeriod.documentId,
      subjectLevel: base.subjectLevel.documentId, zoomLink: "https://meeting.example.test/admin" } } as never);
    const learner = base.students[0]; assert.ok(learner);
    if (!await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: learner.documentId } } })) await host.documents(PROFILE).create({ data: { idamboxUser: learner.documentId } as never });
    await seedMemberships(host, () => host.documents(CLASS).update({ documentId: cls.documentId, data: { students: [learner.documentId], tutors: [actors.two.documentId] } } as never));
    await host.documents("api::lms-module.lms-module").create({ data: { title: "PRIVATE_CONTENT_SENTINEL", moduleType: "LESSON", lmsClass: cls.documentId, orderIndex: 999 } as never });
    const get = (suffix: string, token = actors.tokens.administratorOne, method = "GET") => runtime.request(`/api/v1/lms/admin${suffix}`, { method, headers: { authorization: `Bearer ${token}` } });
    const paths = ["/classes", `/classes/${cls.documentId}`, `/classes/${cls.documentId}/roster`, "/references?kind=campuses"];
    const names = ["ListClasses", "GetClass", "GetRoster", "GetReferences"];
    for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
      for (let i = 0; i < paths.length; i++) {
        const response = await get(paths[i], token); assert.equal(response.status, 200, await response.clone().text());
        const value = await response.json(); schema(names[i], value);
        assert.match(response.headers.get("cache-control") ?? "", /no-store/);
        for (const secret of ["PRIVATE_CONTENT_SENTINEL", "password", "externalSubject", "answers", "released", "unreleased", "gradebook", "guardianEmail"]) assert.equal(JSON.stringify(value).includes(secret), false);
      }
    }
    const filtered = await get(`/classes?campusId=${campus.documentId}&pageSize=1`);
    const value = await filtered.json() as any; assert.equal(value.pagination.total, 1); assert.equal(value.data[0].documentId, cls.documentId);
    const roster = await (await get(`/classes/${cls.documentId}/roster`)).json() as any;
    assert.equal(roster.data[0].studentId, learner.documentId); assert.equal(roster.data[0].enrolmentId, null);
    for (const id of ["bad", "z".repeat(24), learner.documentId]) for (const suffix of ["", "/roster"]) assert.equal((await get(`/classes/${id}${suffix}`)).status, 404);
    for (const query of ["populate=*", "page=0", "pageSize=101", "page=1&page=2", "filters[x]=1"]) {
      for (const suffix of ["/classes", `/classes/${cls.documentId}/roster`]) assert.equal((await get(`${suffix}?${query}`)).status, 400);
    }
    for (const kind of ["campuses", "academicPeriods", "subjectLevels", "tutors"]) {
      const response = await get(`/references?kind=${kind}&pageSize=1`); assert.equal(response.status, 200); schema("GetReferences", await response.json());
    }
    assert.equal((await get("/references?kind=roles")).status, 400);
    assert.equal((await get(`/classes?q=${"a".repeat(121)}`)).status, 400);
    assert.equal((await get(`/classes/${cls.documentId}?populate=*`)).status, 400);
    assert.equal((await get("/references?kind=tutors&populate=*")).status, 400);
    // Class scalars and relation ids only: minting the refusal tokens below sets a person's externalSubject, which is not a class change.
    const classState = async () => { const row = await host.db.query(CLASS).findOne({ where: { documentId: cls.documentId }, populate: { students: { select: ["documentId"] }, tutors: { select: ["documentId"] } } }) as any;
      return { ...row, students: row.students.map((x: any) => x.documentId).sort(), tutors: row.tutors.map((x: any) => x.documentId).sort() }; };
    const rowsBefore = await classState();
    const eventsBefore = await host.db.query("api::lms-event-log.lms-event-log").count();
    for (const method of ["POST", "PUT", "DELETE"]) assert.ok([404, 405].includes((await get(`/classes/${cls.documentId}/roster`, undefined, method)).status));
    for (const token of [actors.tokens.parentOnly, actors.tokens.copiedAdmin, actors.tokens.sourcePrincipal, actors.tokens.administratorCsrm,
      await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com")), await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"))]) {
      for (const suffix of paths) assert.equal((await get(suffix, token)).status, 403);
    }
    const functions = await host.db.query("api::function.function").findOne({ where: { name: "Enrolments", application: { slug: "lms" } } }); assert.ok(functions);
    await host.documents("api::role.role").update({ documentId: actors.admin.documentId, data: { functions: [functions.documentId] } });
    for (const suffix of paths) assert.equal((await get(suffix)).status, 403);
    assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), eventsBefore);
    assert.deepEqual(await classState(), rowsBefore);
  } finally { await runtime.close(); }
});

test("HTTP operational class reads refuse a separately booted disabled LMS", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_classes_disabled", { IDAMBOX_APP_LMS_ENABLED: "false" });
  try {
    const token = await runtime.token(await runtime.subjectFor("jane.doe@idambox.com"));
    for (const suffix of ["/classes", `/classes/${"a".repeat(24)}`, `/classes/${"a".repeat(24)}/roster`, "/references?kind=campuses"]) {
      const response = await runtime.request(`/api/v1/lms/admin${suffix}`, { headers: { authorization: `Bearer ${token}` } }); assert.equal(response.status, 403);
    }
    for (const [method, suffix] of [["POST", "/classes"], ["PUT", `/classes/${"a".repeat(24)}`], ["PUT", `/classes/${"a".repeat(24)}/tutors`]]) {
      const response = await runtime.request(`/api/v1/lms/admin${suffix}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ data: {} }) });
      assert.equal(response.status, 403);
    }
  } finally { await runtime.close(); }
});

test("administrative class writes validate exact closed fields and bounds without a Strapi boot", () => {
  const create = { requestId: "00000000-0000-4000-8000-000000000000", className: "Class", campusId: "a".repeat(24), academicPeriodId: "b".repeat(24), subjectLevelId: "c".repeat(24) };
  for (const key of ["students", "tutors", "content", "modules", "announcements", "coverImage", "campus", "academicPeriod", "subjectLevel"]) {
    assert.throws(() => validateLmsInput("lms/admin-create-class", { body: { data: { ...create, [key]: { connect: ["d".repeat(24)] } } } }), { status: 400 });
  }
  for (const extra of [{ className: "a".repeat(121) }, { description: "a".repeat(501) }, { classDayTime: "a".repeat(121) }, { zoomLink: "http://meeting.example.test" },
    { zoomLink: "https://a.test/" + "x".repeat(2048) }, { startDate: "2099-02-30" }]) {
    assert.throws(() => validateLmsInput("lms/admin-create-class", { body: { data: { ...create, ...extra } } }), { status: 400 });
  }
  validateLmsInput("lms/admin-create-class", { body: { data: { ...create, className: "a".repeat(120), description: "a".repeat(500), classDayTime: "a".repeat(120), zoomLink: "https://meeting.example.test", startDate: "2099-01-01", endDate: "2099-03-31" } } });
});

test("active class reference guard compares resulting relation ids and allows scalar edits", async () => {
  const current: any = { id: 1, documentId: "a".repeat(24), campus: { documentId: "b".repeat(24) }, academicPeriod: { documentId: "c".repeat(24) }, subjectLevel: { documentId: "d".repeat(24) } };
  for (const active of ["enrolment", "session", null]) {
    const host = { db: { query: (uid: string) => ({ findOne: async () => uid.includes("enrolment") ? (active === "enrolment" ? { id: 2 } : null) : active === "session" ? { id: 3 } : null }) } } as any;
    await assertClassReferencesMutable(host, current, { description: "Editable", campus: { set: [current.campus.documentId] } });
    for (const field of ["campus", "academicPeriod", "subjectLevel"]) for (const value of ["z".repeat(24), { set: ["z".repeat(24)] }, { connect: ["z".repeat(24)], disconnect: [current[field].documentId] }]) {
      if (active) await assert.rejects(assertClassReferencesMutable(host, current, { [field]: value }), { code: "CLASS_REFERENCES_IMMUTABLE" });
      else await assertClassReferencesMutable(host, current, { [field]: value });
    }
  }
});

bothEngines("audited operational class create and update", async (dialect, t) => {
  const { randomUUID } = await import("node:crypto");
  const runtime = await bootLmsDomainRuntime("admin_class_writes", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const service = f.load("lms/admin/classes/service") as typeof import("../src/lms/admin/classes/service");
  const replay = f.load("lms/audit/replay") as typeof import("../src/lms/audit/replay");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const actor = (person = f.admin, create = false, id = f.cls.documentId) => auditActor(host, person.documentId, modules, create ? service.CREATE_CLASS : service.UPDATE_CLASS, undefined, create ? undefined : { classId: id });
  const row = (id: string) => host.db.query(CLASS).findOne({ where: { documentId: id }, populate: ["campus", "academicPeriod", "subjectLevel", "students", "tutors"] });
  const state = async () => ({ classes: (await host.db.query(CLASS).findMany({ populate: ["campus", "academicPeriod", "subjectLevel", "students", "tutors"], orderBy: { id: "asc" } })).map((cls: any) => ({
    ...cls, ...Object.fromEntries(["campus", "academicPeriod", "subjectLevel"].map(key => [key, cls[key]?.documentId ?? null])),
    students: cls.students.map((p: any) => p.documentId).sort(), tutors: cls.tutors.map((p: any) => p.documentId).sort() })), events: await host.db.query("api::lms-event-log.lms-event-log").findMany({ orderBy: { id: "asc" } }) });
  let classSequence = 0;
  const body = () => ({ requestId: randomUUID(), className: `Operational create ${++classSequence}`, campusId: f.campus.documentId, academicPeriodId: f.period.documentId, subjectLevelId: f.subjectLevel.documentId });
  const edit = async (id = f.cls.documentId, extra: object = {}) => ({ requestId: randomUUID(), expectedUpdatedAt: new Date((await row(id)).updatedAt).toISOString(), ...extra });
  try {
    await t.test("create has exact DTO, replay one row/event, digest conflict, and versioned partial edits", async () => {
      const input = { ...body(), startDate: "2099-01-01", endDate: "2099-03-01", zoomLink: "https://meeting.example.test/class" };
      const admitted = await actor(f.admin, true);
      const created = await service.writeAdminClass(host, admitted, undefined, input); schema("CreateClass", created);
      const saved = await state();
      assert.deepEqual(await service.writeAdminClass(host, admitted, undefined, input), created);
      assert.deepEqual(await state(), saved);
      await assert.rejects(service.writeAdminClass(host, admitted, undefined, { ...input, className: "Changed digest" }), { code: "REQUEST_REPLAY_CONFLICT" });
      await assert.rejects(service.writeAdminClass(host, admitted, undefined, { ...input, campusId: "z".repeat(24) }), { code: "REQUEST_REPLAY_CONFLICT", status: 409 });
      const id = created.data.documentId, updateActor = await actor(f.admin, false, id), patch = await edit(id, { description: "Updated", classDayTime: "Monday 4 pm" });
      const updated = await service.writeAdminClass(host, updateActor, id, patch); schema("UpdateClass", updated);
      assert.equal(updated.data.className, input.className); assert.equal(updated.data.description, "Updated");
      assert.deepEqual(await service.writeAdminClass(host, updateActor, id, patch), updated);
      await assert.rejects(service.writeAdminClass(host, updateActor, id, { ...patch, requestId: randomUUID() }), { code: "STALE_WRITE" });
      const events = await f.events(id); assert.deepEqual(events.map(e => e.eventType), ["CLASS_CREATED", "CLASS_UPDATED"]);
      assert.equal(JSON.stringify(events).includes(input.zoomLink), false);
    });
    await t.test("closed shape, text bounds, HTTPS, valid dates, period containment and nonempty update", async () => {
      const admitted = await actor(f.admin, true);
      for (const extra of [{ className: "x".repeat(121) }, { description: "x".repeat(501) }, { classDayTime: "x".repeat(121) }, { zoomLink: `https://a.test/${"x".repeat(2048)}` },
        { zoomLink: "http://example.test" }, { zoomLink: "https://" }, { startDate: "2099-02-30" }, { startDate: "2099-02-01", endDate: "2099-02-01" },
        { startDate: "2099-03-01", endDate: "2099-02-01" }, ...["students", "tutors", "modules", "announcements", "coverImage", "campus", "subjectLevel", "academicPeriod", "content"].map(key => ({ [key]: { connect: [f.admin.documentId] } }))]) {
        const before = await state();
        await assert.rejects(service.writeAdminClass(host, admitted, undefined, { ...body(), ...extra }), (error: any) => error.status === 400 || /LMS_FIELD_INVALID/.test(error.message));
        assert.deepEqual(await state(), before);
      }
      await assert.rejects(service.writeAdminClass(host, await actor(), f.cls.documentId, await edit()), { status: 400, code: "EMPTY_CLASS" });
      const bounded = await f.create("api::lms-academic-period.lms-academic-period", { year: 2099, periodType: "TERM", sequence: 2, startDate: "2099-04-01T00:00:00Z", endDate: "2099-06-30T23:59:59Z" });
      for (const dates of [{ startDate: "2099-03-31" }, { endDate: "2099-07-01" }]) {
        const before = await state();
        await assert.rejects(service.writeAdminClass(host, admitted, undefined, { ...body(), academicPeriodId: bounded.documentId, ...dates }), /LMS_FIELD_INVALID/);
        assert.deepEqual(await state(), before);
      }
      schema("CreateClass", await service.writeAdminClass(host, admitted, undefined, { ...body(), academicPeriodId: bounded.documentId, startDate: "2099-04-01", endDate: "2099-06-30" }));
      for (const key of ["campusId", "subjectLevelId", "academicPeriodId"]) await assert.rejects(service.writeAdminClass(host, admitted, undefined, { ...body(), [key]: "z".repeat(24) }), { status: 404 });
    });
    await t.test("active enrolment or existing session freezes all references but permits scalar edits", async () => {
      const otherCampus = await f.create("api::lms-campus.lms-campus", { name: "Other class campus", code: "OTHER" });
      const otherPeriod = await f.create("api::lms-academic-period.lms-academic-period", { year: 2099, periodType: "TERM", sequence: 3 });
      const subject = await f.create("api::lms-subject.lms-subject", { name: "Other class subject" });
      const level = await f.create("api::lms-level.lms-level", { name: "Other class level", value: 98 });
      const otherSubject = await f.create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: level.documentId });
      const changes = { campusId: otherCampus.documentId, academicPeriodId: otherPeriod.documentId, subjectLevelId: otherSubject.documentId };
      // An unused class can change all references.
      await service.writeAdminClass(host, await actor(), f.cls.documentId, await edit(f.cls.documentId, changes));
      await service.writeAdminClass(host, await actor(), f.cls.documentId, await edit(f.cls.documentId, { campusId: f.campus.documentId, academicPeriodId: f.period.documentId, subjectLevelId: f.subjectLevel.documentId }));
      const waiting = await f.waitlist();
      await f.lifecycle.placeAdminEnrolment(host, await f.actor("place"), waiting.documentId, { ...f.input(waiting), classId: f.cls.documentId });
      const scheduled = await f.create(CLASS, { className: "Scheduled class", campus: f.campus.documentId, subjectLevel: f.subjectLevel.documentId, academicPeriod: f.period.documentId });
      await f.create(f.SESSION, { lmsClass: scheduled.documentId, campus: f.campus.documentId, startsAt: "2099-02-01T09:00:00Z", endsAt: "2099-02-01T10:00:00Z" });
      for (const id of [f.cls.documentId, scheduled.documentId]) {
        for (const [key, value] of Object.entries(changes)) {
          const before = await state();
          await assert.rejects(service.writeAdminClass(host, await actor(f.admin, false, id), id, await edit(id, { [key]: value })), { status: 409, code: "CLASS_REFERENCES_IMMUTABLE" });
          assert.deepEqual(await state(), before);
        }
        // Probe the existing guards below the trusted writer as well; do not issue a new capability.
        const persisted = await row(id), manager = host.db.entityManager as any;
        for (const [field, target] of [["campus", otherCampus], ["academicPeriod", otherPeriod], ["subjectLevel", otherSubject]] as const) {
          const refused = async (write: () => Promise<unknown>, label: string) => {
            const before = await state();
            // The generic bulk guard refuses numeric relation input first (LMS_RELATION_INPUT_INVALID); any of these refusals, with unchanged state, proves no bypass.
            await assert.rejects(write(), /CLASS_REFERENCES_IMMUTABLE|LMS_.*FORBIDDEN|LMS_REQUIRED_RELATION|LMS_RELATION_INPUT_INVALID/, label);
            assert.deepEqual(await state(), before, label);
          };
          for (const value of [target.documentId, { set: [target.documentId] }, { connect: [target.documentId] }]) {
            await refused(() => host.documents(CLASS).update({ documentId: id, data: { [field]: value } } as never), `Document Service ${field}`);
          }
          const numeric = { [field]: { set: [{ id: target.id }] } };
          await refused(() => host.db.query(CLASS).update({ where: { id: persisted.id }, data: numeric } as never), `raw ${field}`);
          await refused(() => host.db.query(CLASS).updateMany({ where: { id: persisted.id }, data: numeric } as never), `bulk ${field}`);
          for (const method of ["attachRelations", "updateRelations"]) {
            await refused(() => manager[method](CLASS, persisted.id, numeric), `${method} ${field}`);
          }
          // Actual declared inverse on the new parent; adding the class here would rebind its reference.
          const uid = field === "campus" ? "api::lms-campus.lms-campus" : field === "academicPeriod" ? "api::lms-academic-period.lms-academic-period" : "api::lms-subject-level.lms-subject-level";
          await refused(() => host.documents(uid as never).update({ documentId: target.documentId,
            data: { classes: { connect: [id] } } } as never), `inverse Document Service ${field}`);
          await refused(() => manager.updateRelations(uid, target.id, { classes: { connect: [{ id: persisted.id }] } }), `inverse relation manager ${field}`);
        }
        await service.writeAdminClass(host, await actor(f.admin, false, id), id, await edit(id, { description: "Still editable", campusId: f.campus.documentId }));
      }
    });
    await t.test("both Administrator compositions refuse resulting self additions at the guarded transaction; valid operations preserve another Tutor", async () => {
      const target = await f.serviceAdministrator("Administrator Two", "class-other-tutor@example.test");
      for (const persona of ["Administrator One", "Administrator Two"]) {
        const admin = await f.serviceAdministrator(persona, `${persona.replace(/ /g, "-").toLowerCase()}-classes@example.test`);
        for (const create of [true, false]) {
          const admitted = await actor(admin, create), id = create ? undefined : f.cls.documentId;
          for (const tutors of [[admin.documentId], { set: [admin.documentId] }, { connect: [admin.documentId] }]) {
            const before = await state();
            await assert.rejects(replay.runAdminRequest(host, admitted, { requestId: randomUUID(), body: { tutors }, target: { type: "class", documentId: id ?? null } }, {
              admit: async () => {}, checkVersion: async () => {}, mutate: async () => {
                await service.writeOperationalClass(host, admitted, id, { tutors }); throw new Error("SELF_GUARD_NOT_REACHED");
              },
            }), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
            assert.deepEqual(await state(), before);
          }
          // Public ClassInput rejects even eligible nested Tutors, independently of the transaction guard.
          await assert.rejects(service.writeAdminClass(host, admitted, id, { ...(create ? body() : await edit()), tutors: [target.documentId] } as never), { status: 400 });
          const valid = await service.writeAdminClass(host, admitted, id, create ? body() : await edit(f.cls.documentId, { description: "Reviewed class" }));
          assert.ok(valid.data.documentId);
        }
        await seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.cls.documentId, data: { tutors: [target.documentId] } } as never));
        await service.writeAdminClass(host, await actor(admin), f.cls.documentId, await edit(f.cls.documentId, { description: "Other person's class" }));
        assert.deepEqual((await row(f.cls.documentId)).tutors.map((x: any) => x.documentId), [target.documentId]);
      }
    });
    await t.test("audit append failure rolls back create and update, then the same request can succeed", async () => {
      for (const create of [true, false]) {
        const admitted = await actor(f.admin, create), id = create ? undefined : f.cls.documentId, input = create ? body() : await edit(f.cls.documentId, { description: "Rollback test" });
        const before = await state(); let fail = true;
        host.documents.use(async (ctx, next) => { if (fail && ctx.uid === "api::lms-event-log.lms-event-log" && ctx.action === "create") throw new Error("TEST_CLASS_AUDIT_FAILURE"); return next(); });
        try { await assert.rejects(service.writeAdminClass(host, admitted, id, input), /TEST_CLASS_AUDIT_FAILURE/); } finally { fail = false; }
        assert.deepEqual(await state(), before);
        await service.writeAdminClass(host, admitted, id, input);
      }
    });
  } finally { f.restore(); await runtime.close(); }
});

test("bounded Tutor assignment contract accepts zero/twenty and rejects duplicates, twenty-one and open fields", () => {
  const ids = Array.from({ length: 21 }, (_, n) => n.toString(36).padStart(24, "a"));
  const check = (tutorIds: string[], extra = {}) => validateLmsInput("lms/admin-set-class-tutors", { params: { classId: "z".repeat(24) }, body: { data: {
    requestId: "00000000-0000-4000-8000-000000000000", expectedUpdatedAt: "2026-12-08T00:00:00.000Z", reason: "Reviewed assignment", tutorIds, ...extra } } });
  check([]); check(ids.slice(0, 20));
  for (const value of [ids, [ids[0], ids[0]], ["bad"]]) assert.throws(() => check(value), { status: 400 });
  for (const extra of [{ students: [] }, { tutors: { set: [] } }, { roles: [] }, { reason: "" }]) assert.throws(() => check([], extra), { status: 400 });
});

bothEngines("bounded audited class Tutor sets and operational bypass closure", async (dialect, t) => {
  const { randomUUID } = await import("node:crypto");
  const runtime = await bootLmsDomainRuntime("admin_class_tutors", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const service = f.load("lms/admin/classes/service") as typeof import("../src/lms/admin/classes/service");
  const authority = f.load("lms/model/tutor-authority") as typeof import("../src/lms/model/tutor-authority");
  const replay = f.load("lms/audit/replay") as typeof import("../src/lms/audit/replay");
  const roleService = f.load("lms/admin/people/tutor-role") as typeof import("../src/lms/admin/people/tutor-role");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const actor = (person = f.admin) => auditActor(host, person.documentId, modules, service.SET_CLASS_TUTORS, undefined, { classId: f.cls.documentId });
  const row = () => host.db.query(CLASS).findOne({ where: { documentId: f.cls.documentId }, populate: ["students", "tutors"] });
  const input = async (tutorIds: string[]) => ({ requestId: randomUUID(), expectedUpdatedAt: new Date((await row()).updatedAt).toISOString(), tutorIds, reason: "Reviewed Tutor allocation" });
  const state = async () => { const cls = await row(); return { ...cls, students: cls.students.map((p: any) => p.documentId).sort(), tutors: cls.tutors.map((p: any) => p.documentId).sort(), events: await f.events(f.cls.documentId) }; };
  const set = async (ids: string[], person = f.admin) => service.setAdminClassTutors(host, await actor(person), f.cls.documentId, await input(ids));
  try {
    const one = await f.serviceAdministrator("Administrator One", "assign-one@example.test");
    const two = await f.serviceAdministrator("Administrator Two", "assign-two@example.test");
    const other = await f.serviceAdministrator("Administrator Two", "assign-other@example.test");
    const tutorRole = await host.db.query("api::role.role").findOne({ where: { name: "Tutor" } }); assert.ok(tutorRole);
    await t.test("both Administrator compositions refuse self through every trusted relation shape; retaining and removing self work", async () => {
      for (const person of [one, two]) {
        await set([]);
        const admitted = await actor(person);
        let before = await state();
        await assert.rejects(service.setAdminClassTutors(host, admitted, f.cls.documentId, await input([person.documentId])), { code: "SELF_ADMINISTRATION_REFUSED", status: 409 });
        assert.deepEqual(await state(), before);
        for (const value of [[person.documentId], { set: [person.documentId] }, { connect: [{ documentId: person.documentId }] }]) {
          const body = await input([person.documentId]); before = await state();
          await assert.rejects(replay.runAdminRequest(host, admitted, { requestId: body.requestId, body, target: { type: "class", documentId: f.cls.documentId } }, {
            admit: async () => {}, checkVersion: async () => {}, mutate: async () => { await authority.writeOperationalTutors(host, admitted, f.cls.documentId, value); throw new Error("SELF_BYPASS"); },
          }), { code: "SELF_ADMINISTRATION_REFUSED", status: 409 });
          assert.deepEqual(await state(), before);
        }
        await set([other.documentId], person);
        // Standing comes from the identity owner, never from an assignment operation.
        await host.documents(USER).update({ documentId: person.documentId, data: { roles: { connect: [tutorRole.documentId] } } } as never);
        await seedMemberships(host, () => host.documents(CLASS).update({ documentId: f.cls.documentId, data: { tutors: { set: [person.documentId] } } } as never));
        await set([person.documentId, other.documentId], person); // existing self adds no access
        await set([other.documentId], person); // self removal
      }
    });
    await t.test("twenty eligible Tutors, empty set, safe DTO/event, replay and stale/digest conflicts preserve Students", async () => {
      const tutors = [other.documentId];
      for (let n = 1; n < 20; n++) tutors.push((await f.create(USER, { username: `bounded-${n}`, email: `bounded-${n}@example.test`, displayName: `Tutor ${n}`, accountStatus: "active", protected: false, roles: [tutorRole.documentId] })).documentId);
      const lead = await f.waitlist();
      await f.lifecycle.placeAdminEnrolment(host, await f.actor("place"), lead.documentId, { ...f.input(lead), classId: f.cls.documentId });
      const students = (await state()).students;
      const admitted = await actor(), body = await input(tutors);
      const result = await service.setAdminClassTutors(host, admitted, f.cls.documentId, body); schema("SetClassTutors", result);
      assert.equal(result.data.tutors.length, 20); assert.deepEqual((await state()).students, students);
      const saved = await state();
      await service.setAdminClassTutors(host, admitted, f.cls.documentId, body); assert.deepEqual(await state(), saved);
      await assert.rejects(service.setAdminClassTutors(host, admitted, f.cls.documentId, { ...body, reason: "Changed reason" }), { code: "REQUEST_REPLAY_CONFLICT", status: 409 });
      await assert.rejects(service.setAdminClassTutors(host, admitted, f.cls.documentId, { ...body, requestId: randomUUID() }), { code: "STALE_WRITE", status: 409 });
      const events = await f.events(f.cls.documentId), event = events.find((e: any) => e.correlationId === body.requestId)!;
      assert.equal(event.eventType, "CLASS_TUTORS_CHANGED"); assert.equal(event.reason, body.reason);
      assert.equal(JSON.stringify(event.payload).includes("@example.test"), false);
      await set([]); assert.deepEqual((await state()).tutors, []); assert.deepEqual((await state()).students, students);
      for (const ids of [[...tutors, one.documentId], [other.documentId, other.documentId]]) {
        const before = await state(); await assert.rejects(set(ids), { status: 400 }); assert.deepEqual(await state(), before);
      }
    });
    await t.test("inactive, protected, non-Tutor and unknown candidates refuse atomically", async () => {
      const inactive = await f.serviceAdministrator("Administrator Two", "assign-inactive@example.test");
      await host.documents(USER).update({ documentId: inactive.documentId, data: { accountStatus: "inactive" } });
      const protectedPerson = await f.serviceAdministrator("Administrator Two", "assign-protected@example.test");
      await f.load("iam/identity/write-context").runManualProtection(host, protectedPerson.documentId, true);
      const nonTutor = await f.serviceAdministrator("Administrator One", "assign-no-role@example.test");
      const iam = await f.create("api::application.application", { name: "IAM", slug: "iam", applicationStatus: "active" });
      const provisioning = await f.create("api::function.function", { name: "Identity Provisioning", application: iam.documentId });
      await f.create("api::role.role", { name: "Identity Provisioning", application: iam.documentId, birthright: false, functions: [provisioning.documentId] });
      const source = await f.load("iam/identity/source-registration").registerIdentitySource(host, { name: "Assignment source", username: "assignment-source-service", email: "assignment-service@example.test", displayName: "Assignment service" });
      const principal = await f.load("iam/identity/source-principal").resolveSourcePrincipal(host, source.documentId); assert.ok(principal);
      const sourced = await f.load("iam/identity/write-context").runSourceMutation(host, principal, "create", undefined, () => f.create(USER, { username: "assignment-source-user", email: "assignment-source-user@example.test", displayName: "Source person", accountStatus: "active", protected: false, roles: [], identitySource: source.documentId, sourceExternalId: "assignment-source-user" }));
      for (const id of [inactive.documentId, protectedPerson.documentId, nonTutor.documentId, sourced.documentId, source.serviceUser.documentId, "z".repeat(24)]) {
        const before = await state(); await assert.rejects(set([id]), { status: id === "z".repeat(24) ? 404 : 409 }); assert.deepEqual(await state(), before);
      }
    });
    await t.test("audit append failure rolls back version, links and request identity; same body retries", async () => {
      const admitted = await actor(), body = await input([other.documentId]), before = await state(); let fail = true;
      host.documents.use(async (ctx, next) => { if (fail && ctx.uid === "api::lms-event-log.lms-event-log" && ctx.action === "create") throw new Error("TEST_TUTOR_APPEND_FAILURE"); return next(); });
      try { await assert.rejects(service.setAdminClassTutors(host, admitted, f.cls.documentId, body), /TEST_TUTOR_APPEND_FAILURE/); } finally { fail = false; }
      assert.deepEqual(await state(), before);
      await service.setAdminClassTutors(host, admitted, f.cls.documentId, body);
    });
    await t.test("Document Service, raw, bulk, nested, inverse and Role-definition bypasses refuse without state changes", async () => {
      const before = await state();
      const manager = host.db.entityManager as any;
      for (const field of ["tutors", "students"]) for (const value of [null, [], { set: [] }, { connect: [other.documentId] }, { disconnect: [other.documentId] }]) {
        await assert.rejects(host.documents(CLASS).update({ documentId: f.cls.documentId, data: { [field]: value } } as never));
        await assert.rejects(host.db.query(CLASS).update({ where: { id: f.cls.id }, data: { [field]: value } } as never));
        await assert.rejects(host.db.query(CLASS).updateMany({ where: { id: f.cls.id }, data: { [field]: value } } as never));
        for (const method of ["attachRelations", "updateRelations"]) await assert.rejects(manager[method](CLASS, f.cls.id, { [field]: value }), /LMS_.*FORBIDDEN/);
        await assert.rejects(host.documents(CLASS).create({ data: { className: "Refused nested class", campus: f.campus.documentId,
          academicPeriod: f.period.documentId, subjectLevel: f.subjectLevel.documentId, [field]: value } } as never), /LMS_.*FORBIDDEN/);
      }
      for (const data of [{ name: "Reclassified Tutor" }, { birthright: true }, { idamboxUsers: { set: [] } }, { application: null }]) {
        await assert.rejects(host.db.query("api::role.role").update({ where: { id: tutorRole.id }, data } as never), /LMS_OPERATIONAL_WRITE_FORBIDDEN/);
      }
      for (const method of ["delete", "deleteMany"]) await assert.rejects((host.db.query(CLASS) as any)[method]({ where: { id: f.cls.id } }), /LMS_.*FORBIDDEN|LMS_DEPENDANTS_EXIST/);
      await assert.rejects(manager.deleteRelations(CLASS, f.cls.id), /LMS_.*FORBIDDEN/);
      const schemas = host.contentTypes as any;
      // Membership relations are currently one-way. Assert that fact instead of claiming a vacuous inverse probe.
      assert.equal(Object.values(schemas).flatMap((schema: any) => Object.values(schema.attributes)).some((attr: any) =>
        attr.target === CLASS && ["students", "tutors"].includes(attr.mappedBy ?? attr.inversedBy)), false);
      assert.deepEqual(await state(), before);
    });
    await t.test("parallel exact requests append once; different administrators competing on one version have one winner", async () => {
      const admitted = await actor(), body = await input([other.documentId]);
      const before = (await f.events(f.cls.documentId)).length;
      await Promise.all([1, 2, 3].map(() => service.setAdminClassTutors(host, admitted, f.cls.documentId, body)));
      assert.equal((await f.events(f.cls.documentId)).length, before + 1);
      const version = await input([]), actors = await Promise.all([one, two].map(person => actor(person)));
      const race = await Promise.allSettled(actors.map(admitted => service.setAdminClassTutors(host, admitted, f.cls.documentId, { ...version, requestId: randomUUID() })));
      assert.equal(race.filter(result => result.status === "fulfilled").length, 1);
      assert.equal((race.find(result => result.status === "rejected") as PromiseRejectedResult).reason.code, "STALE_WRITE");
    });
    await t.test("parallel assignment/revoke serializes eligibility; regrant restores no assignment", async () => {
      const revokeActor = await auditActor(host, f.admin.documentId, modules, roleService.REVOKE_TUTOR, undefined, { personId: other.documentId });
      const assignActor = await actor(two), body = await input([other.documentId]);
      const person = await host.db.query(USER).findOne({ where: { documentId: other.documentId } });
      const result = await Promise.allSettled([
        service.setAdminClassTutors(host, assignActor, f.cls.documentId, body),
        roleService.changeAdminTutorRole(host, revokeActor, other.documentId, { requestId: randomUUID(), expectedUpdatedAt: new Date(person.updatedAt).toISOString(), reason: "Tutor retired" }),
      ]);
      assert.equal(result[1].status, "fulfilled");
      if (result[0].status === "rejected") assert.ok(["PERSON_INELIGIBLE", "STALE_WRITE"].includes(result[0].reason.code));
      assert.equal((await state()).tutors.includes(other.documentId), false);
      const grantActor = await auditActor(host, f.admin.documentId, modules, roleService.GRANT_TUTOR, undefined, { personId: other.documentId });
      const revoked = await host.db.query(USER).findOne({ where: { documentId: other.documentId } });
      await roleService.changeAdminTutorRole(host, grantActor, other.documentId, { requestId: randomUUID(), expectedUpdatedAt: new Date(revoked.updatedAt).toISOString(), reason: "Tutor returns" });
      assert.equal((await state()).tutors.includes(other.documentId), false);
    });
  } finally { f.restore(); await runtime.close(); }
});

test("HTTP Tutor assignment enforces exact admission, self refusals, closed fields and replay", { timeout: 600_000 }, async () => {
  const { randomUUID } = await import("node:crypto");
  const runtime = await bootLmsEndpointRuntime("admin_class_tutors_http");
  const host = runtime.strapi;
  try {
    const actors = await createAdminMatrixActors(runtime);
    const existing = await host.db.query(CLASS).findOne({ populate: ["subjectLevel", "academicPeriod"] }); assert.ok(existing);
    const campus = await host.documents("api::lms-campus.lms-campus").create({ data: { name: "Tutor assignment campus", code: "TUTOR-HTTP" } }); assert.ok(campus);
    const cls = await host.documents(CLASS).create({ data: { className: "HTTP Tutor allocation", campus: campus.documentId, subjectLevel: existing.subjectLevel.documentId, academicPeriod: existing.academicPeriod.documentId } } as never); assert.ok(cls);
    const tutor = await host.db.query(USER).findOne({ where: { email: "lms.tutor@idambox.com" } }); assert.ok(tutor);
    const body = async (tutorIds: string[] = []) => ({ requestId: randomUUID(), expectedUpdatedAt: new Date((await host.db.query(CLASS).findOne({ where: { documentId: cls.documentId } })).updatedAt).toISOString(), tutorIds, reason: "Reviewed HTTP Tutor allocation" });
    const put = (data: unknown, token?: string, id = cls.documentId, query = "") => runtime.request(`/api/v1/lms/admin/classes/${id}/tutors${query}`, { method: "PUT", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ data }) });
    const state = async () => { const row = await host.db.query(CLASS).findOne({ where: { documentId: cls.documentId }, populate: ["tutors", "students"] }); return { ...row, tutors: row.tutors.map((p: any) => p.documentId).sort(), students: row.students.map((p: any) => p.documentId).sort(), count: await host.db.query("api::lms-event-log.lms-event-log").count() }; };
    const before = await state();
    assert.equal((await put(await body())).status, 401);
    for (const token of [actors.tokens.parentOnly, actors.tokens.sourcePrincipal, actors.tokens.copiedAdmin, actors.tokens.administratorCsrm]) assert.equal((await put(await body(), token)).status, 403);
    for (const [person, token] of [[actors.one, actors.tokens.administratorOne], [actors.two, actors.tokens.administratorTwo]] as const) {
      const response = await put(await body([person.documentId]), token); assert.equal(response.status, 409);
      assert.ok(JSON.stringify(await response.json()).includes("SELF_ADMINISTRATION_REFUSED"));
      assert.deepEqual(await state(), before);
    }
    const token = actors.tokens.administratorOne;
    assert.equal((await put({ ...await body(), students: [] }, token)).status, 400);
    assert.equal((await put(await body(), token, "bad")).status, 404); // admitted malformed and foreign ids are uniformly 404 (21-04)
    assert.equal((await put(await body(), token, "z".repeat(24))).status, 404);
    assert.equal((await put(await body(), token, cls.documentId, "?populate=*")).status, 400);
    const fn = await host.db.query("api::function.function").findOne({ where: { name: "Classes", menuPath: "Admin:Classes", application: { slug: "lms" } }, populate: ["functionApis"] }); assert.ok(fn);
    const all = fn.functionApis.map((api: any) => api.documentId);
    const narrowed = fn.functionApis.filter((api: any) => api.url !== "PUT:/api/v1/lms/admin/classes/{classId}/tutors").map((api: any) => api.documentId);
    assert.equal(narrowed.length, all.length - 1);
    await host.documents("api::function.function").update({ documentId: fn.documentId, data: { functionApis: narrowed } } as never);
    try { assert.equal((await put(await body(), token)).status, 403); }
    finally { await host.documents("api::function.function").update({ documentId: fn.documentId, data: { functionApis: all } } as never); }
    assert.deepEqual(await state(), before);
    const input = await body([tutor.documentId]), response = await put(input, token); assert.equal(response.status, 200);
    schema("SetClassTutors", await response.json()); assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    const saved = await state(); assert.equal((await put(input, token)).status, 200); assert.deepEqual(await state(), saved);
    assert.equal((await put({ ...input, reason: "Changed reason" }, token)).status, 409);
    assert.equal((await put({ ...input, requestId: randomUUID() }, token)).status, 409);
  } finally { await runtime.close(); }
});
