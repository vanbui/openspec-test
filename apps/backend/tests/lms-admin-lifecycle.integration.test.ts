import { serviceAdministrator } from "./helpers/lms-admin-lifecycle-fixture";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { auditActor } from "./helpers/lms-admin-admission";

bothEngines("administrative approval locks, replay and self refusal", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_lifecycle", { dialect });
  const host = runtime.strapi;
  const load = (name: string) => require(path.resolve(host.dirs.dist.root, `src/${name}`));
  const lifecycle = load("lms/enrolment/lifecycle") as typeof import("../src/lms/enrolment/lifecycle");
  const approval = load("lms/enrolment/approve") as typeof import("../src/lms/enrolment/approve");
  const modules = { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") };
  const create = (uid: string, data: Record<string, unknown>) => host.documents(uid as never).create({ data } as never) as unknown as Promise<{ id: number; documentId: string; updatedAt: string }>;
  const CLASS = "api::lms-class.lms-class", USER = "api::idambox-user.idambox-user", LEAD = "api::lms-enrolment.lms-enrolment";
  let sequence = 0, provisions = 0;
  const restore = approval.setEnrolmentProvisionerForTests(host, async (instance, lead) => {
    provisions++;
    return instance.documents(USER).create({ data: { username: lead.contactEmail, email: lead.contactEmail,
      displayName: `${lead.firstName} ${lead.lastName}`, accountStatus: "active", protected: false, grantsGeneration: 0 } });
  });
  try {
    const campus = await create("api::lms-campus.lms-campus", { name: "Lifecycle Campus", code: "LIFECYCLE" });
    const period = await create("api::lms-academic-period.lms-academic-period", { year: 2099, periodType: "TERM", sequence: 1 });
    const subject = await create("api::lms-subject.lms-subject", { name: "Lifecycle Subject" });
    const level = await create("api::lms-level.lms-level", { name: "Lifecycle Level", value: 99 });
    const subjectLevel = await create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: level.documentId });
    const cls = await create("api::lms-class.lms-class", { className: "Lifecycle Class", campus: campus.documentId, academicPeriod: period.documentId, subjectLevel: subjectLevel.documentId });
    const lead = (email?: string) => create(LEAD, { firstName: "Adult", lastName: "Applicant", contactEmail: email ?? `lifecycle-${++sequence}@example.test`, dateOfBirth: "1990-01-01", campus: campus.documentId });
    const body = (row: { updatedAt: string }) => ({ requestId: randomUUID(), expectedUpdatedAt: new Date(row.updatedAt).toISOString(), destination: "WAITLIST" as const,
      academicPeriodId: period.documentId, subjectLevelId: subjectLevel.documentId, reason: "Family requested a place." });
    await t.test("retirement leaves no unmanaged decision, lifecycle, user association or bulk alternative", async () => {
      // Several enrolment guards stand in layers (decision, lifecycle, association, bulk write); whichever answers first must
      // refuse with a domain error, and the row is compared unchanged below.
      const refused = (error: unknown) => error instanceof Error && ["LmsDomainError", "ValidationError"].includes(error.name)
        && /FORBIDDEN|trusted|approval action/i.test(error.message);
      const row = await lead();
      const learner = await create(USER, { username: "retirement-user", email: "retirement-user@example.test", displayName: "Retirement User", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const before = await host.db.query(LEAD).findOne({ where: { id: row.id }, populate: ["provisionedUser", "predecessor", "lmsClass"] });
      for (const data of [{ enrolmentStatus: "APPROVED" }, { lifecycleStatus: "WAITLIST" }, { provisionedUser: learner.documentId },
        { predecessor: row.documentId }, { lmsClass: cls.documentId }, { pendingContacts: [] }]) {
        await assert.rejects(host.documents(LEAD).update({ documentId: row.documentId, data } as never), refused);
        await assert.rejects(host.db.query(LEAD).update({ where: { id: row.id }, data }), refused);
        await assert.rejects(host.db.query(LEAD).updateMany({ where: { id: row.id }, data }), refused);
        await assert.rejects(host.db.query(LEAD).createMany({ data: [{ firstName: "Forged", lastName: "Approval", contactEmail: "forged@example.test", ...data }] }), refused);
      }
      for (const field of ["provisionedUser", "predecessor", "lmsClass"]) for (const change of [{ connect: [learner.id] }, { disconnect: [learner.id] }, { set: [] }]) {
        await assert.rejects(host.db.entityManager.updateRelations(LEAD, row.id, { [field]: change } as never), refused);
      }
      assert.deepEqual(await host.db.query(LEAD).findOne({ where: { id: row.id }, populate: ["provisionedUser", "predecessor", "lmsClass"] }), before);
    });
    const eventCount = () => host.db.query("api::lms-event-log.lms-event-log").count();
    for (const persona of ["Administrator One", "Administrator Two"]) {
      const admin = await create(USER, { username: `admin-${++sequence}`, email: `admin-${sequence}@example.test`, displayName: persona, accountStatus: "active", protected: false, grantsGeneration: 0 });
      const actor = await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve", undefined, { enrolmentId: "a".repeat(24) });
      await t.test(`${persona}: normalized applicant email refuses before provisioning`, async () => {
        const row = await lead(`ADMIN-${sequence}@EXAMPLE.TEST`);
        const before = await eventCount(), count = provisions;
        await assert.rejects(lifecycle.approveAdminEnrolment(host, actor, row.documentId, body(row)), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
        assert.equal(await eventCount(), before); assert.equal(provisions, count);
        assert.equal((await host.db.query(LEAD).findOne({ where: { documentId: row.documentId } })).enrolmentStatus, "PENDING");
      });
      await t.test(`${persona}: parallel waitlist replays once; other person succeeds`, async () => {
        const row = await lead(), request = body(row), before = provisions;
        const results = await Promise.all([lifecycle.approveAdminEnrolment(host, actor, row.documentId, request), lifecycle.approveAdminEnrolment(host, actor, row.documentId, request)]);
        assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]); assert.equal(provisions, before + 1);
        const stored = await host.db.query(LEAD).findOne({ where: { documentId: row.documentId }, populate: ["provisionedUser", "lmsClass"] });
        assert.equal(stored.lifecycleStatus, "WAITLIST"); assert.equal(stored.lmsClass, null); assert.equal(stored.pendingContacts.length, 1);
        const contact = stored.pendingContacts[0];
        const event = await host.db.query("api::lms-event-log.lms-event-log").findOne({ where: { documentId: contact.decisionEventId } });
        assert.equal(event.eventType, "ENROLMENT_APPROVED"); assert.equal(event.schemaVersion, 2);
        assert.equal(JSON.stringify(event).includes("externalSubject"), false);
        await assert.rejects(lifecycle.approveAdminEnrolment(host, actor, row.documentId, { ...request, reason: "changed" }), { status: 409, code: "REQUEST_REPLAY_CONFLICT" });
        await assert.rejects(lifecycle.approveAdminEnrolment(host, actor, row.documentId, { ...request, requestId: randomUUID() }), { status: 409, code: "ALREADY_APPROVED" });
        // Stored linkage is independently guarded, even when the applicant email differs.
        const meta = host.db.metadata.get(LEAD);
        const relation = meta.attributes.provisionedUser as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } };
        const join = relation.joinTable;
        await host.db.getConnection(join.name).where(join.joinColumn.name, stored.id).update({ [join.inverseJoinColumn.name]: admin.id });
        const eventsBefore = await eventCount();
        await assert.rejects(lifecycle.approveAdminEnrolment(host, actor, row.documentId, request), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
        assert.equal(await eventCount(), eventsBefore);
      });
    }
    await t.test("CLASS membership and append failure rollback", async () => {
      const admin = await create(USER, { username: "class-admin", email: "class-admin@example.test", displayName: "Class Admin", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const actor = await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve", undefined, { enrolmentId: "a".repeat(24) });
      const row = await lead(), request = { ...body(row), destination: "CLASS" as const, classId: cls.documentId, academicPeriodId: undefined, subjectLevelId: undefined };
      delete request.academicPeriodId; delete request.subjectLevelId;
      await lifecycle.approveAdminEnrolment(host, actor, row.documentId, request);
      const stored = await host.db.query(LEAD).findOne({ where: { documentId: row.documentId }, populate: ["provisionedUser"] });
      const target = await host.db.query("api::lms-class.lms-class").findOne({ where: { documentId: cls.documentId }, populate: ["students"] });
      assert.deepEqual(target.students.map((user: { documentId: string }) => user.documentId), [stored.provisionedUser.documentId]);
      const event = await host.db.query("api::lms-event-log.lms-event-log").findOne({ where: { targetDocumentId: row.documentId, eventType: "ENROLMENT_APPROVED" } });
      assert.equal(event.payload.after.classId, cls.documentId);
      assert.equal(event.payload.after.academicPeriodId, period.documentId);
      assert.equal(event.payload.after.subjectLevelId, subjectLevel.documentId);
      const failed = await lead();
      const writer = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log");
      const original = writer.appendAdminEvent;
      writer.appendAdminEvent = async () => { throw new Error("append refused"); };
      const before = await host.db.query(USER).count();
      try { await assert.rejects(lifecycle.approveAdminEnrolment(host, actor, failed.documentId, body(failed)), /append refused/); }
      finally { writer.appendAdminEvent = original; }
      assert.equal(await host.db.query(USER).count(), before);
      assert.equal((await host.db.query(LEAD).findOne({ where: { documentId: failed.documentId } })).enrolmentStatus, "PENDING");
    });
    await t.test("explicit placement: matching references, replay, self refusal and serialized membership", async () => {
      const membership = load("lms/enrolment/membership") as typeof import("../src/lms/enrolment/membership");
      const writer = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log");
      const admin = await create(USER, { username: "placement-admin", email: "placement-admin@example.test", displayName: "Placement Admin", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const approve = await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve", undefined, { enrolmentId: "a".repeat(24) });
      const actor = await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place", undefined, { enrolmentId: "a".repeat(24) });
      const stored = (id: string) => host.db.query(LEAD).findOne({ where: { documentId: id }, populate: ["provisionedUser", "lmsClass"] });
      const waitlist = async () => {
        const row = await lead();
        await lifecycle.approveAdminEnrolment(host, approve, row.documentId, body(row));
        return stored(row.documentId);
      };
      const request = (row: { updatedAt: string }) => ({ expectedUpdatedAt: new Date(row.updatedAt).toISOString(), requestId: randomUUID(), reason: "Family accepted the class place.", classId: cls.documentId });
      // Deliberately inject malformed persisted evidence for refusal tests; no workflow capability is exposed.
      const inject = async (row: { id: number }, data: Record<string, unknown>) => {
        const meta = host.db.metadata.get(LEAD);
        const columns = Object.fromEntries(Object.entries(data).map(([key, value]) => [(meta.attributes[key] as { columnName: string }).columnName, value]));
        await host.db.getConnection(meta.tableName).where("id", row.id).update(columns);
      };
      const link = async (row: { id: number }, field: string, target: { id: number }) => {
        const relation = host.db.metadata.get(LEAD).attributes[field] as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } };
        const table = relation.joinTable;
        await host.db.getConnection(table.name).where(table.joinColumn.name, row.id).delete();
        await host.db.getConnection(table.name).insert({ [table.joinColumn.name]: row.id, [table.inverseJoinColumn.name]: target.id });
      };
      for (const persona of ["Administrator One", "Administrator Two"]) {
        const self = await serviceAdministrator(host, persona, `place-self-${++sequence}@example.test`);
        const own = await auditActor(host, self.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place", undefined, { enrolmentId: "a".repeat(24) });
        const selfEmail = (await host.db.query(USER).findOne({ where: { id: self.id } })).email;
        for (const equality of ["person", "email"]) {
          const row = await waitlist();
          if (equality === "person") await link(row, "provisionedUser", self);
          else await inject(row, { contactEmail: String(selfEmail).toUpperCase() });
          const before = await stored(row.documentId), events = await eventCount(), sends = provisions;
          await assert.rejects(lifecycle.placeAdminEnrolment(host, own, row.documentId, request(row)), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
          assert.deepEqual(await stored(row.documentId), before); assert.equal(await eventCount(), events); assert.equal(provisions, sends);
          assert.equal(await host.db.query(CLASS).count({ where: { documentId: cls.documentId, students: { documentId: self.documentId } } }), 0);
        }
        const other = await waitlist();
        await lifecycle.placeAdminEnrolment(host, own, other.documentId, request(other));
        assert.equal((await stored(other.documentId)).lifecycleStatus, "ENROLLED");
      }
      const row = await waitlist(), input = request(row), before = await eventCount();
      const peer = await create(USER, { username: "placement-peer", email: "placement-peer@example.test", displayName: "Placement Peer", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const peerActor = await auditActor(host, peer.documentId, modules, actor.operation, undefined, { enrolmentId: "a".repeat(24) });
      const results = await Promise.all([lifecycle.placeAdminEnrolment(host, actor, row.documentId, input), lifecycle.placeAdminEnrolment(host, actor, row.documentId, input)]);
      assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]);
      assert.equal(await eventCount(), before + 1);
      const placed = await stored(row.documentId);
      assert.equal(placed.lifecycleStatus, "ENROLLED"); assert.equal(placed.lmsClass.documentId, cls.documentId);
      assert.equal(new Date(placed.waitlistedAt).toISOString(), new Date(row.waitlistedAt).toISOString());
      assert.equal(placed.pendingContacts.length, row.pendingContacts.length + 1);
      const target = await host.db.query(CLASS).findOne({ where: { documentId: cls.documentId }, populate: ["students"] });
      assert.equal(target.students.filter((person: { documentId: string }) => person.documentId === row.provisionedUser.documentId).length, 1);
      await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, row.documentId, { ...input, reason: "Changed digest" }), { status: 409, code: "REQUEST_REPLAY_CONFLICT" });
      await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, row.documentId, { ...input, requestId: randomUUID() }), { status: 409, code: "STALE_WRITE" });
      const reads = load("lms/admin/enrolments/reads") as typeof import("../src/lms/admin/enrolments/reads");
      const response = await reads.enrolmentAction(host, row.documentId, input.requestId, undefined, actor);
      assert.equal(response.data.eventIds.length, 1);
      const schemas = load("lms/http/schemas") as typeof import("../src/lms/http/schemas");
      schemas.validateLmsValue(schemas.LMS_SCHEMAS.LmsAdminPortalPlaceEnrolmentResponse, response);
      assert.equal(await membership.membershipRequired(host, row.provisionedUser.documentId, cls.documentId, row.documentId), false);
      const duplicate = await waitlist();
      await link(duplicate, "provisionedUser", row.provisionedUser);
      await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, duplicate.documentId, request(duplicate)), { status: 409, code: "DUPLICATE_ENROLMENT" });
      assert.equal(await membership.membershipRequired(host, row.provisionedUser.documentId, cls.documentId, duplicate.documentId), true);
      const competing = await waitlist();
      const raced = await Promise.allSettled([actor, peerActor].map(who => lifecycle.placeAdminEnrolment(host, who, competing.documentId, request(competing))));
      assert.equal(raced.filter(result => result.status === "fulfilled").length, 1);
      assert.equal((raced.find(result => result.status === "rejected") as PromiseRejectedResult).reason.code, "STALE_WRITE");
      assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count({ where: { targetDocumentId: competing.documentId, eventType: "ENROLMENT_PLACED" } }), 1);
      for (const field of ["campus", "subjectLevel", "academicPeriod"]) {
        const bad = await waitlist();
        const other = field === "campus" ? await create("api::lms-campus.lms-campus", { name: "Other campus", code: "OTHER" })
          : field === "academicPeriod" ? await create("api::lms-academic-period.lms-academic-period", { year: 2098, periodType: "TERM", sequence: 1 })
          : await create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: (await create("api::lms-level.lms-level", { name: "Other level", value: 98 })).documentId });
        await link(bad, field, other);
        await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, bad.documentId, request(bad)), { status: 409, code: "INVALID_DESTINATION" });
      }
      const missing = await waitlist();
      await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, missing.documentId, { ...request(missing), classId: "z".repeat(24) }), { status: 409, code: "INVALID_DESTINATION" });
      const applicant = await lead();
      await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, applicant.documentId, request(applicant)), { status: 409, code: "INVALID_TRANSITION" });
      const expired = await waitlist();
      await host.documents(CLASS).update({ documentId: cls.documentId, data: { endDate: "2020-01-01T00:00:00.000Z" } });
      await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, expired.documentId, request(expired)), { status: 409, code: "INVALID_DESTINATION" });
      await host.documents(CLASS).update({ documentId: cls.documentId, data: { endDate: null } } as never);
      for (const state of ["TRIAL", "PLACEMENT", "WITHDRAWN"]) {
        const active = await waitlist();
        await inject(active, { lifecycleStatus: state });
        await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, active.documentId, request(active)), { status: 409, code: "INVALID_TRANSITION" });
      }
      const overflow = await waitlist();
      await inject(overflow, { pendingContacts: JSON.stringify(Array(50).fill(overflow.pendingContacts[0])) });
      await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, overflow.documentId, request(overflow)), { status: 409, code: "CONTACT_BACKLOG_FULL" });
      const rollback = await waitlist(), saved = await stored(rollback.documentId), count = await eventCount();
      const original = writer.appendAdminEvent;
      writer.appendAdminEvent = async () => { throw new Error("placement append refused"); };
      try { await assert.rejects(lifecycle.placeAdminEnrolment(host, actor, rollback.documentId, request(rollback)), /placement append refused/); }
      finally { writer.appendAdminEvent = original; }
      assert.deepEqual(await stored(rollback.documentId), saved); assert.equal(await eventCount(), count);
      assert.equal(await host.db.query(CLASS).count({ where: { documentId: cls.documentId, students: { documentId: rollback.provisionedUser.documentId } } }), 0);
      for (const students of [{ disconnect: [row.provisionedUser.documentId] }, { set: [] }, null]) {
        await assert.rejects(host.documents(CLASS).update({ documentId: cls.documentId, data: { students } } as never), /LMS_MEMBERSHIP_WRITE_FORBIDDEN/);
        await assert.rejects(host.db.query(CLASS).update({ where: { documentId: cls.documentId }, data: { students } }), /LMS_MEMBERSHIP_WRITE_FORBIDDEN/);
        await assert.rejects(host.db.entityManager.updateRelations(CLASS, cls.id, { students } as never), /LMS_MEMBERSHIP_WRITE_FORBIDDEN/);
      }
      await assert.rejects(host.db.entityManager.deleteRelations(CLASS, cls.id), /LMS_MEMBERSHIP_WRITE_FORBIDDEN/);
    });
    await t.test("different administrators race on one applicant without duplicate provisioning", async () => {
      const actors = [];
      for (const index of [1, 2]) {
        const admin = await create(USER, { username: `race-admin-${index}`, email: `race-admin-${index}@example.test`, displayName: "Race Admin", accountStatus: "active", protected: false, grantsGeneration: 0 });
        actors.push(await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve", undefined, { enrolmentId: "a".repeat(24) }));
      }
      const row = await lead(), before = provisions;
      const results = await Promise.allSettled(actors.map(actor => lifecycle.approveAdminEnrolment(host, actor, row.documentId, body(row))));
      assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
      const refused = results.find(result => result.status === "rejected") as PromiseRejectedResult;
      assert.equal(refused.reason.status, 409); assert.equal(provisions, before + 1);
      const stored = await host.db.query(LEAD).findOne({ where: { documentId: row.documentId } });
      assert.equal(stored.pendingContacts.length, 1);
      const events = await host.db.query("api::lms-event-log.lms-event-log").findMany({ where: { targetDocumentId: row.documentId } });
      assert.equal(events.filter(event => event.payload?._request).length, 1);
    });
    await t.test("sibling approvals reuse guardian, add Parent and requested consents once", async () => {
      const app = await host.db.query("api::application.application").findOne({ where: { slug: "lms" } }) ?? await create("api::application.application", { name: "LMS", slug: "lms", applicationStatus: "active" });
      if (!await host.db.query("api::role.role").findOne({ where: { name: "Parent", application: { documentId: app.documentId } } })) await create("api::role.role", { name: "Parent", birthright: false, application: app.documentId });
      const admin = await create(USER, { username: "family-admin", email: "family-admin@example.test", displayName: "Family Admin", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const actor = await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve", undefined, { enrolmentId: "a".repeat(24) });
      const other = await create(USER, { username: "family-admin-other", email: "family-admin-other@example.test", displayName: "Other Family Admin", accountStatus: "active", protected: false, grantsGeneration: 0 });
      const actors = [actor, await auditActor(host, other.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve", undefined, { enrolmentId: "a".repeat(24) })];
      const family = await create("api::lms-family-enrolment.lms-family-enrolment", { guardianFirstName: "Family", guardianLastName: "Contact", guardianEmail: "family-guardian@example.test",
        relationship: "PARENT", campus: campus.documentId, privacyNoticeVersion: "2026-11", submittedAt: new Date().toISOString() });
      const children = [];
      for (const index of [1, 2]) children.push(await create(LEAD, { firstName: "Sibling", lastName: String(index), dateOfBirth: "2016-01-01", contactEmail: `sibling-${index}@example.test`,
        campus: campus.documentId, familyEnrolment: family.documentId, childHasOwnEmail: true, requestedConsents: { AI_MARKING: true, MEDIA: false, COMMUNICATION: true } }));
      const requests = children.map(row => body(row));
      await Promise.all(children.map((row, index) => lifecycle.approveAdminEnrolment(host, actors[index], row.documentId, requests[index])));
      const guardian = await host.db.query(USER).findOne({ where: { email: "family-guardian@example.test" }, populate: ["roles"] });
      assert.ok(guardian); assert.deepEqual(guardian.roles.map((role: { name: string }) => role.name), ["Parent"]);
      assert.equal(await host.db.query("api::lms-guardian-link.lms-guardian-link").count({ where: { guardian: { documentId: guardian.documentId }, status: "ACTIVE" } }), 2);
      assert.equal(await host.db.query("api::lms-learner-consent.lms-learner-consent").count(), 4);
      const before = await eventCount(), count = provisions;
      await Promise.all(children.map((row, index) => lifecycle.approveAdminEnrolment(host, actors[index], row.documentId, requests[index])));
      assert.equal(await eventCount(), before); assert.equal(provisions, count);
      const reads = load("lms/admin/enrolments/reads") as typeof import("../src/lms/admin/enrolments/reads");
      const schemas = load("lms/http/schemas") as typeof import("../src/lms/http/schemas");
      const projected = await reads.enrolmentAction(host, children[0].documentId, requests[0].requestId, undefined, actor);
      schemas.validateLmsValue(schemas.LMS_SCHEMAS.LmsAdminPortalApproveEnrolmentResponse, projected);
      assert.equal(projected.data.enrolment.pendingContacts[0].recipient.email, guardian.email);
    });
  } finally { restore(); await runtime.close(); }
});
