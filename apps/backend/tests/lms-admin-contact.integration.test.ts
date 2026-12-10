import test from "node:test";
import { bootLmsEndpointRuntime, createAdminMatrixActors, assertLmsWireSchema } from "./helpers/lms-endpoint-runtime";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { auditActor } from "./helpers/lms-admin-admission";

bothEngines("rejection and bounded family contact", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_contact", { dialect });
  const host = runtime.strapi;
  const load = (name: string) => require(path.resolve(host.dirs.dist.root, `src/${name}`));
  const lifecycle = load("lms/enrolment/lifecycle") as typeof import("../src/lms/enrolment/lifecycle");
  const contacts = load("lms/enrolment/contacts") as typeof import("../src/lms/enrolment/contacts");
  const password = load("lms/enrolment/password-setup") as typeof import("../src/lms/enrolment/password-setup");
  const reads = load("lms/admin/enrolments/reads") as typeof import("../src/lms/admin/enrolments/reads");
  const schemas = load("lms/http/schemas") as typeof import("../src/lms/http/schemas");
  const modules = { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") };
  const create = (uid: string, data: Record<string, unknown>) => host.documents(uid as never).create({ data } as never) as unknown as Promise<{ id: number; documentId: string; updatedAt: string }>;
  const LEAD = "api::lms-enrolment.lms-enrolment", USER = "api::idambox-user.idambox-user", EVENT = "api::lms-event-log.lms-event-log";
  let sequence = 0;
  const lead = (email = `contact-${++sequence}@example.test`) => create(LEAD, { firstName: "Contact", lastName: "Applicant", contactEmail: email });
  const request = (row: { updatedAt: string }) => ({ requestId: randomUUID(), expectedUpdatedAt: new Date(row.updatedAt).toISOString(), reason: "No suitable place is available." });
  const counts = async () => Promise.all([USER, "api::lms-learner-profile.lms-learner-profile", "api::lms-guardian-link.lms-guardian-link", EVENT].map(uid => host.db.query(uid as never).count()));
  const setBacklog = async (row: { id: number }, length: number) => {
    const meta = host.db.metadata.get(LEAD);
    const column = (meta.attributes.pendingContacts as { columnName: string }).columnName;
    const item = { decisionEventId: "a".repeat(24), action: "HISTORICAL", createdAt: new Date().toISOString(), summary: "Earlier decision", reason: "Family request", recipient: { name: "Contact Applicant", email: "contact@example.test", phone: null } };
    await host.db.getConnection(meta.tableName).where({ id: row.id }).update({ [column]: JSON.stringify(Array.from({ length }, () => item)) });
  };
  try {
    for (const name of ["Administrator One", "Administrator Two"]) {
      const admin = await create(USER, { username: `contact-admin-${++sequence}`, email: `contact-admin-${sequence}@example.test`, displayName: name, accountStatus: "active", protected: false, grantsGeneration: 0 });
      const actor = await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reject", undefined, { enrolmentId: "a".repeat(24) });
      await t.test(`${name}: rejection creates no identity, replay and stale guards`, async () => {
        const row = await lead(), body = request(row), before = await counts();
        await lifecycle.rejectAdminEnrolment(host, actor, row.documentId, body);
        const after = await counts(); assert.deepEqual(after.slice(0, 3), before.slice(0, 3)); assert.equal(after[3], before[3] + 1);
        const result = await reads.enrolmentAction(host, row.documentId, body.requestId);
        schemas.validateLmsValue(schemas.LMS_SCHEMAS.LmsAdminPortalRejectEnrolmentResponse, result);
        assert.equal(result.data.enrolment.enrolmentStatus, "REJECTED"); assert.equal(result.data.enrolment.lifecycleStatus, "REJECTED");
        assert.equal(result.data.enrolment.pendingContacts.length, 1); assert.equal(result.data.enrolment.pendingContacts[0].reason, body.reason);
        assert.equal(result.data.enrolment.provisionedUser, null);
        assert.notEqual(result.data.enrolment.updatedAt, new Date(row.updatedAt).toISOString());
        assert.equal((await lifecycle.rejectAdminEnrolment(host, actor, row.documentId, body)).replayed, true);
        assert.deepEqual(await counts(), after);
        await assert.rejects(lifecycle.rejectAdminEnrolment(host, actor, row.documentId, { ...body, requestId: randomUUID() }), { status: 409 });
        const stale = await lead();
        await assert.rejects(lifecycle.rejectAdminEnrolment(host, actor, stale.documentId, { ...request(stale), expectedUpdatedAt: "2000-01-01T00:00:00Z" }), { status: 409, code: "STALE_WRITE" });
        for (const reason of ["", "   ", "x".repeat(501)]) await assert.rejects(lifecycle.rejectAdminEnrolment(host, actor, stale.documentId, { ...request(stale), reason }), { status: 400 });
      });
      await t.test(`${name}: email and stored user self guards have no effects`, async () => {
        for (const linked of [false, true]) {
          const storedAdmin = await host.db.query(USER).findOne({ where: { documentId: admin.documentId } });
          const row = await lead(linked ? undefined : String(storedAdmin.email).toUpperCase());
          if (linked) {
            const meta = host.db.metadata.get(LEAD);
            const join = (meta.attributes.provisionedUser as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }).joinTable;
            await host.db.getConnection(join.name).insert({ [join.joinColumn.name]: row.id, [join.inverseJoinColumn.name]: admin.id });
          }
          const before = await counts();
          await assert.rejects(lifecycle.rejectAdminEnrolment(host, actor, row.documentId, request(row)), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
          assert.deepEqual(await counts(), before);
          assert.equal((await host.db.query(LEAD).findOne({ where: { documentId: row.documentId } })).enrolmentStatus, "PENDING");
        }
      });
      await t.test(`${name}: 49 becomes 50; 50/51 refuse before decision; append rollback`, async () => {
        const allowed = await lead(); await setBacklog(allowed, 49);
        const fresh = await host.db.query(LEAD).findOne({ where: { documentId: allowed.documentId } });
        await lifecycle.rejectAdminEnrolment(host, actor, allowed.documentId, request(fresh));
        assert.equal((await reads.enrolmentDetail(host, allowed.documentId)).pendingContacts.length, 50);
        for (const size of [50, 51]) {
          const row = await lead(); await setBacklog(row, size); const before = await counts();
          await assert.rejects(lifecycle.rejectAdminEnrolment(host, actor, row.documentId, request(row)), { status: 409, code: "CONTACT_BACKLOG_FULL" });
          assert.deepEqual(await counts(), before);
          assert.equal((await host.db.query(LEAD).findOne({ where: { documentId: row.documentId } })).enrolmentStatus, "PENDING");
        }
        const row = await lead(), writer = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log"), original = writer.appendAdminEvent;
        const before = await counts(); writer.appendAdminEvent = async () => { throw new Error("append refused"); };
        try { await assert.rejects(lifecycle.rejectAdminEnrolment(host, actor, row.documentId, request(row)), /append refused/); }
        finally { writer.appendAdminEvent = original; }
        assert.deepEqual(await counts(), before);
        assert.equal((await host.db.query(LEAD).findOne({ where: { documentId: row.documentId } })).enrolmentStatus, "PENDING");
      });
      const contactActor = await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/family_contact", undefined, { enrolmentId: "a".repeat(24) });
      const passwordActor = await auditActor(host, admin.documentId, modules, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/password_setup", undefined, { enrolmentId: "a".repeat(24) });
      const decided = async () => {
        const row = await lead(); await lifecycle.rejectAdminEnrolment(host, actor, row.documentId, request(row));
        const detail = await reads.enrolmentDetail(host, row.documentId);
        return { row, body: { requestId: randomUUID(), expectedUpdatedAt: detail.updatedAt, decisionEventId: detail.pendingContacts[0].decisionEventId,
          channel: "PHONE" as "PHONE" | "IN_PERSON" | "EMAIL", contactedAt: new Date().toISOString(), outcome: "Told the family the decision and reason." } };
      };
      await t.test(`${name}: phone/in-person acknowledgement removes exactly one task and replays once`, async () => {
        for (const channel of ["PHONE", "IN_PERSON"] as const) {
          const { row, body } = await decided(); body.channel = channel;
          if (channel === "PHONE") {
            const meta = host.db.metadata.get(LEAD), stored = await host.db.query(LEAD).findOne({ where: { documentId: row.documentId } });
            const marker = { ...stored.pendingContacts[0], decisionEventId: "b".repeat(24), summary: "Another outstanding decision" };
            await host.db.getConnection(meta.tableName).where({ id: row.id }).update({ [(meta.attributes.pendingContacts as { columnName: string }).columnName]: JSON.stringify([...stored.pendingContacts, marker]) });
          }
          const before = await counts();
          const results = await Promise.all([contacts.recordFamilyContact(host, contactActor, row.documentId, body), contacts.recordFamilyContact(host, contactActor, row.documentId, body)]);
          assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]);
          const detail = await reads.enrolmentDetail(host, row.documentId); assert.equal(detail.pendingContacts.length, channel === "PHONE" ? 1 : 0);
          assert.equal((await counts())[3], before[3] + 1);
          const event = await host.db.query(EVENT).findOne({ where: { correlationId: body.requestId } });
          assert.equal(event.eventType, "FAMILY_CONTACT_RECORDED"); assert.equal(event.payload.after.channel, channel);
          assert.equal(event.payload.after.decisionEventId, body.decisionEventId);
        }
      });
      await t.test(`${name}: contact timing, decision, email proof, unsuccessful outcomes and append rollback`, async () => {
        const { row, body } = await decided(), before = await counts();
        for (const extra of [
          { contactedAt: "2000-01-01T00:00:00Z" }, { contactedAt: "2999-01-01T00:00:00Z" }, { outcome: "No answer; left voicemail" },
          { decisionEventId: "z".repeat(24) }, { channel: "EMAIL" as const, sendReference: "queued-stub" },
          { channel: "EMAIL" as const, sendReference: "password-setup" }, { channel: "EMAIL" as const, sendReference: body.decisionEventId },
        ]) await assert.rejects(contacts.recordFamilyContact(host, contactActor, row.documentId, { ...body, ...extra }), { status: 409 });
        assert.deepEqual(await counts(), before); assert.equal((await reads.enrolmentDetail(host, row.documentId)).pendingContacts.length, 1);
        const writer = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log"), original = writer.appendAdminEvent;
        writer.appendAdminEvent = async () => { throw new Error("append refused"); };
        try { await assert.rejects(contacts.recordFamilyContact(host, contactActor, row.documentId, body), /append refused/); }
        finally { writer.appendAdminEvent = original; }
        assert.deepEqual(await counts(), before); assert.equal((await reads.enrolmentDetail(host, row.documentId)).pendingContacts.length, 1);
        await contacts.recordFamilyContact(host, contactActor, row.documentId, body);
        await assert.rejects(contacts.recordFamilyContact(host, contactActor, row.documentId, { ...body, outcome: "Different outcome" }), { status: 409 });
      });
      await t.test(`${name}: both new services refuse stored user and normalized email self targets`, async () => {
        const storedAdmin = await host.db.query(USER).findOne({ where: { documentId: admin.documentId } });
        for (const linked of [false, true]) {
          const row = await lead(linked ? undefined : String(storedAdmin.email).toUpperCase());
          if (linked) {
            const join = (host.db.metadata.get(LEAD).attributes.provisionedUser as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }).joinTable;
            await host.db.getConnection(join.name).insert({ [join.joinColumn.name]: row.id, [join.inverseJoinColumn.name]: admin.id });
          }
          const before = await counts(), basic = { requestId: randomUUID(), expectedUpdatedAt: new Date(row.updatedAt).toISOString() };
          await assert.rejects(contacts.recordFamilyContact(host, contactActor, row.documentId, { ...basic, decisionEventId: "a".repeat(24), channel: "PHONE", contactedAt: new Date().toISOString(), outcome: "Told the family." }), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
          await assert.rejects(password.resendAdminPasswordSetup(host, passwordActor, row.documentId, basic), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
          assert.deepEqual(await counts(), before);
        }
      });
      await t.test(`${name}: revoked guardian cannot acknowledge or replay an old recipient`, async () => {
        const guardian = await create(USER, { username: `guardian-${++sequence}`, email: `guardian-${sequence}@example.test`, displayName: "Guardian Contact", accountStatus: "active", protected: false, grantsGeneration: 0 });
        const child = await create(USER, { username: `child-${++sequence}`, email: `child-${sequence}@example.test`, displayName: "Child Contact", accountStatus: "active", protected: false, grantsGeneration: 0 });
        await create("api::lms-learner-profile.lms-learner-profile", { idamboxUser: child.documentId, enrolmentSource: "ENROL" });
        const row = await create(LEAD, { firstName: "Child", lastName: "Contact", contactEmail: `child-${sequence}@example.test`, dateOfBirth: "2016-01-01" });
        const meta = host.db.metadata.get(LEAD), join = (meta.attributes.provisionedUser as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }).joinTable;
        await host.db.getConnection(meta.tableName).where({ id: row.id }).update({ [(meta.attributes.enrolmentStatus as { columnName: string }).columnName]: "APPROVED" });
        await host.db.getConnection(join.name).insert({ [join.joinColumn.name]: row.id, [join.inverseJoinColumn.name]: child.id });
        const links = load("lms/family/links") as typeof import("../src/lms/family/links");
        const linkInput = { guardian: guardian.documentId, student: child.documentId, relationship: "PARENT" as const, source: "CENTRE" as const, actorDocumentId: null, actorRole: "Test" };
        const link = await links.linkGuardian(host, linkInput);
        const writer = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log");
        await host.db.transaction(async () => {
          const event = await writer.appendAdminEvent(host, contactActor, { eventType: "ENROLMENT_APPROVED", targetType: "enrolment", targetDocumentId: row.documentId, userDocumentId: child.documentId,
            requestId: randomUUID(), dedupeKey: `contact-fixture:${randomUUID()}`, payload: { after: { enrolmentStatus: "APPROVED" } } });
          await contacts.appendDecisionContact(host, contactActor, row.documentId, event.documentId, "APPROVED", "Family requested a place.");
        });
        const detail = await reads.enrolmentDetail(host, row.documentId), body = { requestId: randomUUID(), expectedUpdatedAt: detail.updatedAt, decisionEventId: detail.pendingContacts[0].decisionEventId,
          channel: "PHONE" as const, contactedAt: new Date().toISOString(), outcome: "Told the guardian the decision." };
        await links.revokeGuardianLink(host, link.documentId, { actorDocumentId: null, actorRole: "Test" });
        const before = await counts();
        await assert.rejects(contacts.recordFamilyContact(host, contactActor, row.documentId, body), { status: 409, code: "CONTACT_RECIPIENT_CHANGED" });
        assert.deepEqual(await counts(), before); assert.equal((await reads.enrolmentDetail(host, row.documentId)).pendingContacts.length, 1);
        const replacement = await links.linkGuardian(host, linkInput);
        await contacts.recordFamilyContact(host, contactActor, row.documentId, body);
        await links.revokeGuardianLink(host, replacement.documentId, { actorDocumentId: null, actorRole: "Test" });
        const after = await counts();
        await assert.rejects(contacts.recordFamilyContact(host, contactActor, row.documentId, body), { status: 409, code: "CONTACT_RECIPIENT_CHANGED" });
        assert.deepEqual(await counts(), after);
      });
      await t.test(`${name}: password request commit, replay, throttle and append rollback keep contact outstanding`, async () => {
        const user = await create(USER, { username: `password-${++sequence}`, email: `password-${sequence}@example.test`, displayName: "Password Learner", accountStatus: "active", protected: false, grantsGeneration: 0, externalSubject: `password-subject-${sequence}` });
        await create("api::lms-learner-profile.lms-learner-profile", { idamboxUser: user.documentId, enrolmentSource: "ENROL" });
        const row = await lead();
        // Historical approved fixture below the model guard; production setup uses the approval service.
        const meta = host.db.metadata.get(LEAD);
        await host.db.getConnection(meta.tableName).where({ id: row.id }).update({ [(meta.attributes.enrolmentStatus as { columnName: string }).columnName]: "APPROVED" });
        const join = (meta.attributes.provisionedUser as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }).joinTable;
        await host.db.getConnection(join.name).insert({ [join.joinColumn.name]: row.id, [join.inverseJoinColumn.name]: user.id });
        await setBacklog(row, 1);
        let now = Date.now(); password.setPasswordSetupClockForTests(() => now);
        try {
          const body = { requestId: randomUUID(), expectedUpdatedAt: new Date(row.updatedAt).toISOString() }, before = await counts();
          const writer = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log"), original = writer.appendAdminEvent;
          writer.appendAdminEvent = async () => { throw new Error("append refused"); };
          try { await assert.rejects(password.resendAdminPasswordSetup(host, passwordActor, row.documentId, body), /append refused/); }
          finally { writer.appendAdminEvent = original; }
          assert.deepEqual(await counts(), before); assert.equal(password.passwordSetupAttemptAvailable(row.documentId), true);
          const result = await password.resendAdminPasswordSetup(host, passwordActor, row.documentId, body);
          assert.deepEqual(result, { passwordSetup: "not-configured" });
          assert.deepEqual(await password.resendAdminPasswordSetup(host, passwordActor, row.documentId, body), result);
          assert.equal((await counts())[3], before[3] + 2);
          const current = await reads.enrolmentDetail(host, row.documentId);
          await assert.rejects(password.resendAdminPasswordSetup(host, passwordActor, row.documentId, { requestId: randomUUID(), expectedUpdatedAt: current.updatedAt }), { status: 409, code: "PASSWORD_SETUP_THROTTLED" });
          now += 60_000;
          assert.deepEqual(await password.resendAdminPasswordSetup(host, passwordActor, row.documentId, { requestId: randomUUID(), expectedUpdatedAt: current.updatedAt }), result);
          // A successful transport with an unrecordable outcome stays unknown; same-id retry must not send again.
          const keys = ["IDAMBOX_KEYCLOAK_PROVISIONING", "KEYCLOAK_BASE_URL", "KEYCLOAK_REALM", "KEYCLOAK_ADMIN_CLIENT_ID", "KEYCLOAK_ADMIN_CLIENT_SECRET", "LMS_PUBLIC_URL"];
          const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
          const client = load("keycloak/admin-client") as typeof import("../src/keycloak/admin-client");
          const originalSend = client.KeycloakAdminClient.prototype.executeActionsEmail;
          let sends = 0;
          try {
            Object.assign(process.env, { IDAMBOX_KEYCLOAK_PROVISIONING: "true", KEYCLOAK_BASE_URL: "https://identity.example.test", KEYCLOAK_REALM: "test", KEYCLOAK_ADMIN_CLIENT_ID: "test",
              KEYCLOAK_ADMIN_CLIENT_SECRET: "test-only-placeholder", LMS_PUBLIC_URL: "https://lms.example.test" });
            client.KeycloakAdminClient.prototype.executeActionsEmail = async () => { sends++; };
            const append = writer.appendAdminEvent;
            writer.appendAdminEvent = async (instance, admitted, event) => {
              if (event.dedupeKey.endsWith(":delivery")) throw new Error("outcome unavailable");
              return append(instance, admitted, event);
            };
            now += 60_000;
            const unknown = { requestId: randomUUID(), expectedUpdatedAt: (await reads.enrolmentDetail(host, row.documentId)).updatedAt };
            try {
              assert.deepEqual(await password.resendAdminPasswordSetup(host, passwordActor, row.documentId, unknown), { passwordSetup: "failed" });
              assert.deepEqual(await password.resendAdminPasswordSetup(host, passwordActor, row.documentId, unknown), { passwordSetup: "failed" });
              assert.equal(sends, 1);
            } finally { writer.appendAdminEvent = append; }
          } finally {
            client.KeycloakAdminClient.prototype.executeActionsEmail = originalSend;
            for (const key of keys) if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
          }
          const events = await host.db.query(EVENT).findMany({ where: { targetDocumentId: row.documentId } });
          assert.equal(events.some(event => event.eventType === "FAMILY_CONTACT_RECORDED"), false);
          assert.equal((await reads.enrolmentDetail(host, row.documentId)).pendingContacts.length, 1);
          assert.equal(JSON.stringify(events).includes("password-subject-"), false);
        } finally { password.setPasswordSetupClockForTests(null); }
      });
    }
  } finally { await runtime.close(); }
});

test("HTTP administrative detail and rejection: safe shapes and uniform target refusals", { timeout: 600_000 }, async () => {
  const runtime = await bootLmsEndpointRuntime("admin_contact_http");
  const host = runtime.strapi;
  try {
    const cls = await host.db.query("api::lms-class.lms-class").findOne({ where: { className: "LMS Development Class A" }, populate: ["students"] });
    const actors = await createAdminMatrixActors(runtime, { classId: cls.documentId, childId: cls.students[0].documentId });
    const lead = await host.documents("api::lms-enrolment.lms-enrolment").create({ data: { firstName: "Lead", lastName: "Contact", contactEmail: "detail-contact@example.test", enrolmentStatus: "PENDING" } });
    const get = (id: string, token = actors.tokens.administratorOne) => runtime.request(`/api/v1/lms/admin/enrolments/${id}`, { headers: { authorization: `Bearer ${token}` } });
    for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
      const response = await get(lead.documentId, token); assert.equal(response.status, 200);
      const value = await response.json(); assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalGetEnrolmentResponse" }, value);
      for (const forbidden of ["externalSubject", "dedupeKey", "password", "payload"]) assert.equal(JSON.stringify(value).includes(forbidden), false);
    }
    let missing: unknown;
    for (const id of ["bad", "z".repeat(24), cls.documentId]) {
      const response = await get(id); assert.equal(response.status, 404);
      const value = await response.json(); missing ??= value; assert.deepEqual(value, missing);
    }
    const bad = await runtime.request(`/api/v1/lms/admin/enrolments/${lead.documentId}?populate=*`, { headers: { authorization: `Bearer ${actors.tokens.administratorOne}` } });
    assert.equal(bad.status, 400);
    const before = await host.db.query("api::idambox-user.idambox-user").count();
    const response = await runtime.request(`/api/v1/lms/admin/enrolments/${lead.documentId}/reject`, { method: "POST", headers: { authorization: `Bearer ${actors.tokens.administratorOne}`, "content-type": "application/json" },
      body: JSON.stringify({ data: { requestId: randomUUID(), expectedUpdatedAt: new Date(lead.updatedAt!).toISOString(), reason: "No suitable place is available." } }) });
    assert.equal(response.status, 200, await response.clone().text());
    assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalRejectEnrolmentResponse" }, await response.json());
    assert.equal(await host.db.query("api::idambox-user.idambox-user").count(), before);
  } finally { await runtime.close(); }
});
