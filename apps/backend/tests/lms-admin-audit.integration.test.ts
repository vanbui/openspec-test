import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { safeAdminPayload, validateLmsEvent } from "../src/lms/audit/event-log";
import * as adminContext from "../src/lms/audit/admin-context";
import { admittedAdminActor, assertNoSelfAdministration } from "../src/lms/audit/admin-context";
import * as gate from "../src/platform/function-api-gate";
import * as scope from "../src/policies/lms-record-scope";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { auditActor } from "./helpers/lms-admin-admission";
import { auditDateRange, projectAuditEvent, serveAdminAudit, AUDIT_OPERATION, HISTORY_OPERATION } from "../src/lms/audit/reads";
import { validateLmsValue, LMS_SCHEMAS } from "../src/lms/http/schemas";
import { bootLmsEndpointRuntime, createAdminMatrixActors } from "./helpers/lms-endpoint-runtime";

test("administrative payload rejects nested work and unknown private fields", () => {
  for (const payload of [{ token: "SECRET" }, { before: { password: "SECRET" } }, { after: { status: { work: "SECRET" } } },
    { deliveryOutcome: "SECRET" }, { rowCount: -1 }]) assert.throws(() => safeAdminPayload({ targetLabel: "Class", ...payload }));
  assert.deepEqual(safeAdminPayload({ targetLabel: "Class", before: { status: "open" }, after: { status: "closed" }, rowCount: 0 }),
    { targetLabel: "Class", before: { status: "open" }, after: { status: "closed" }, rowCount: 0 });
  assert.throws(() => admittedAdminActor({} as never, { idamboxUser: { documentId: "actor" } }, "operation"));
  const actor = { documentId: "actor", email: "Owner@Example.test" };
  for (const parties of [{ personDocumentIds: ["actor"] }, { applicantEmail: " owner@example.test " }]) {
    assert.throws(() => assertNoSelfAdministration(actor, parties), { code: "SELF_ADMINISTRATION_REFUSED", status: 409 });
  }
  assertNoSelfAdministration(actor, { personDocumentIds: ["other", "guardian"] });
  assert.throws(() => validateLmsEvent({ eventType: "CLASS_CREATED", occurredAt: new Date(), userDocumentId: null, sourceType: "class", dedupeKey: "x", payload: {} }));
});

test("audit projection retains archived labels/legacy actors and omits private payload and unpublished work", () => {
  const id = "a".repeat(24);
  const value = projectAuditEvent({ documentId: id, occurredAt: "2026-12-07T00:00:00Z", eventType: "CLASS_UPDATED",
    actorRole: "LMS Administrator", targetType: "class", targetDocumentId: "b".repeat(24),
    payload: { targetLabel: "Archived class", adminUserId: 17, before: { status: "open", password: "SECRET" }, after: { status: "closed", work: "SECRET" },
      _request: { digest: "SECRET", outcome: { token: "SECRET" } }, submissionText: "SECRET", tutorFeedback: "SECRET" },
  }, null);
  assert.equal(value.target.label, "Archived class"); assert.equal(value.actor.displayName, "Strapi admin #17"); assert.equal(value.actor.documentId, null);
  assert.deepEqual(value.changes, [{ field: "status", before: "open", after: "closed" }]);
  assert.equal(JSON.stringify(value).includes("SECRET"), false);
  validateLmsValue(LMS_SCHEMAS.LmsAdminAuditEvent, value);
  assert.equal(projectAuditEvent({ documentId: id, occurredAt: "2026-12-07T00:00:00Z", eventType: "APPROVED", payload: {} }, null).actor.displayName, "System");
});

test("audit date windows default to 30 days, allow 366 days and reject reversed/oversize/invalid dates", () => {
  const now = new Date("2026-12-07T00:00:00Z");
  assert.deepEqual(auditDateRange({}, now), { $gte: "2026-11-07T00:00:00.000Z", $lte: now.toISOString() });
  auditDateRange({ from: "2025-12-06T00:00:00Z", to: now.toISOString() });
  for (const query of [{ from: "bad" }, { from: "2027-01-01T00:00:00Z" }, { from: "2025-01-01T00:00:00Z" }]) assert.throws(() => auditDateRange(query, now), { status: 400 });
});

test("audit service admits exact operation, filters before page/labels, and does not audit itself", async () => {
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  const actorId = "a".repeat(24), rowId = "b".repeat(24);
  const host = { db: { query: (uid: string) => ({
    findOne: async () => ({ id: 1, documentId: actorId, displayName: "Actor", accountStatus: "active" }),
    count: async (args: Record<string, unknown>) => { calls.push({ method: "count", args }); return 1; },
    findMany: async (args: Record<string, unknown>) => { assert.equal(uid, "api::lms-event-log.lms-event-log"); calls.push({ method: "page", args });
      return [{ documentId: rowId, occurredAt: new Date(), eventType: "CLASS_UPDATED", targetType: "class", targetDocumentId: rowId,
        payload: { targetLabel: "Class", _request: { digest: "SECRET" } }, actor: { documentId: actorId, displayName: "Actor" } }]; },
  }) } };
  let state: gate.GateState = {};
  await auditActor(host as never, actorId, { context: adminContext, gate, scope }, AUDIT_OPERATION, value => { state = value; });
  const value = await serveAdminAudit(host as never, { state, query: { action: "CLASS_UPDATED", targetType: "class", targetId: rowId, pageSize: "1" } });
  assert.equal(calls.length, 2); assert.deepEqual(calls[0].args.where, calls[1].args.where);
  assert.deepEqual(calls[1].args.orderBy, [{ occurredAt: "desc" }, { documentId: "desc" }]);
  assert.equal(calls[1].args.limit, 1); assert.equal(JSON.stringify(value).includes("SECRET"), false);
  validateLmsValue(LMS_SCHEMAS.LmsAdminPortalListAuditEventsResponse, value);
  await assert.rejects(() => serveAdminAudit(host as never, { state }, true), { status: 403 });
  await assert.rejects(() => serveAdminAudit(host as never, { state, query: { studentId: "1" } }), { status: 400 });
  await assert.rejects(() => serveAdminAudit(host as never, { state, query: { populate: "*" } }), { status: 400 });
  await assert.rejects(() => serveAdminAudit(host as never, { state, query: { page: "1" }, querystring: "page=1&page=2" }), { status: 400 });
});

test("HTTP audit and learner history enforce distinct grants, safe filters, dedupe and uniform targets", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("admin_audit_http");
  try {
    const host = runtime.strapi;
    const classA = await host.db.query("api::lms-class.lms-class").findOne({ where: { className: "LMS Development Class A" } });
    const child = await host.db.query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.one@idambox.com" } });
    // History is a learner read: the person must hold a learner profile, as the authorization-matrix fixture ensures.
    if (!await host.db.query("api::lms-learner-profile.lms-learner-profile").findOne({ where: { idamboxUser: { documentId: child.documentId } } })) {
      await host.documents("api::lms-learner-profile.lms-learner-profile").create({ data: { idamboxUser: child.documentId } as never });
    }
    const actors = await createAdminMatrixActors(runtime, { classId: classA.documentId, childId: child.documentId });
    await t.test("retired legacy history cannot be reached with either portal administrator token", async () => {
      const before = await host.db.query("api::lms-event-log.lms-event-log").count();
      for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
        const response = await runtime.request(`/lms/learners/${child.documentId}/history`, { headers: { authorization: `Bearer ${token}` } });
        assert.ok([401, 403, 404, 405].includes(response.status), String(response.status));
      }
      assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), before);
    });
    const load = (name: string) => require(path.resolve(__dirname, `../../../dist/src/${name}`));
    const log = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log");
    const event = await log.appendLmsEvent(host, { eventType: "LEARNER_PROFILE_UPDATED", occurredAt: new Date(), userDocumentId: child.documentId,
      actorRole: "CentreStaff", sourceType: "learner", sourceDocumentId: child.documentId, dedupeKey: "audit-http-fixture",
      payload: { adminUserId: 19, targetLabel: "Archived learner", rawToken: "SECRET", tutorFeedback: "SECRET", before: { status: "before", rawToken: "SECRET" }, after: { status: "after" } } });
    const get = (path: string, token = actors.tokens.administratorOne) => runtime.request(`/api/v1/lms/admin${path}`, { headers: { authorization: `Bearer ${token}` } });
    for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
      const response = await get("/audit_events?action=LEARNER_PROFILE_UPDATED&pageSize=1", token);
      assert.equal(response.status, 200, await response.clone().text()); assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      const value = await response.json() as { data: { documentId: string; actor: { displayName: string } }[] };
      assert.equal(value.data[0].documentId, event.documentId); assert.equal(value.data[0].actor.displayName, "Strapi admin #19");
      assert.equal(JSON.stringify(value).includes("SECRET"), false);
      validateLmsValue(LMS_SCHEMAS.LmsAdminPortalListAuditEventsResponse, value);
    }
    await t.test("audit-list reads never append, learner opens dedupe by actor/learner/resource/hour", async () => {
      const before = await host.db.query("api::lms-event-log.lms-event-log").count();
      await get("/audit_events"); await get("/audit_events");
      assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), before);
      for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
        for (let i = 0; i < 2; i++) {
          const response = await get(`/people/${child.documentId}/history`, token); assert.equal(response.status, 200, await response.clone().text());
          const value = await response.json() as { data: { documentId: string }[] };
          assert.equal(JSON.stringify(value).includes("SECRET"), false);
          assert.equal(value.data.filter(row => row.documentId === event.documentId).length, 1, "legacy evidence appears once in learner history");
        }
      }
      assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), before + 2);
      const rows = await host.db.query("api::lms-event-log.lms-event-log").findMany({ where: {
        eventType: "LEARNER_RECORD_OPENED", userDocumentId: child.documentId, actor: { documentId: { $in: [actors.one.documentId, actors.two.documentId] } },
      }, populate: ["actor"] });
      assert.deepEqual(rows.map(row => row.actor.documentId).sort(), [actors.one.documentId, actors.two.documentId].sort());
    });
    for (const target of ["1", "z".repeat(24), classA.documentId, actors.one.documentId]) assert.equal((await get(`/people/${target}/history`)).status, 404, target);
    for (const suffix of ["?from=2024-01-01T00:00:00Z&to=2026-01-01T00:00:00Z", "?from=2026-12-07T00:00:00Z&to=2026-12-01T00:00:00Z",
      "?action=unknown", "?actorId=1", "?page=1&page=2", "?populate=*"]) assert.equal((await get(`/audit_events${suffix}`)).status, 400, suffix);
    assert.equal((await get(`/people/${child.documentId}/history?studentId=${actors.one.documentId}`)).status, 400);
    const role = actors.admin;
    const existing = await host.db.query("api::role.role").findOne({ where: { id: role.id }, populate: ["functions"] });
    const functions = existing.functions as { id: number; documentId: string; name: string }[];
    const catalogue = load("bootstrap/idambox-lms-role-function-api-catalogue.json") as { functions: { id: string; name: string }[] };
    const peopleName = catalogue.functions.find(fn => fn.id === "function.admin.people")!.name;
    const peopleFn = functions.find(fn => fn.name === peopleName)!;
    const auditName = catalogue.functions.find(fn => fn.id === "function.admin.audit")!.name;
    const auditFn = functions.find(fn => fn.name === auditName)!;
    await host.documents("api::role.role").update({ documentId: existing.documentId, data: { functions: { set: [auditFn.documentId] } } as never });
    const beforeRestricted = await host.db.query("api::lms-event-log.lms-event-log").count();
    for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
      assert.equal((await get("/audit_events", token)).status, 200);
      assert.equal((await get(`/people/${child.documentId}/history`, token)).status, 403, "audit grant cannot read People history");
    }
    assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), beforeRestricted);
    await host.documents("api::role.role").update({ documentId: existing.documentId, data: { functions: { set: [peopleFn.documentId] } } as never });
    assert.equal((await get(`/people/${child.documentId}/history`)).status, 200);
    assert.equal((await get("/audit_events")).status, 403, "people grant cannot read whole-centre audit");
    await host.documents("api::role.role").update({ documentId: existing.documentId, data: { functions: { set: [] } } as never });
    const beforeDenied = await host.db.query("api::lms-event-log.lms-event-log").count();
    for (const token of [actors.tokens.administratorOne, actors.tokens.administratorTwo]) {
      assert.equal((await get("/audit_events", token)).status, 403);
      assert.equal((await get(`/people/${child.documentId}/history`, token)).status, 403);
    }
    assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), beforeDenied);
  } finally { await runtime.close(); }
});

test("event capability binds host, transaction, exact data, target and one consumption", async () => {
  let transaction: object = {};
  const host = { db: { inTransaction: () => true, transaction: async () => ({ get: () => transaction }),
    query: () => ({ findOne: async () => ({ id: 1, documentId: "actor", email: "actor@example.test" }) }) } };
  const actor = await auditActor(host as never, "actor".padEnd(24, "0"), { context: adminContext, gate, scope });
  const data = {};
  const consume = () => adminContext.consumeAdminEvent(host as never, data, "class", "target", actor.documentId);
  await adminContext.withAdminEvent(host as never, actor, { type: "class", documentId: "target" }, data, async () => {
    const original = transaction; transaction = {};
    await assert.rejects(consume); transaction = original;
    await assert.rejects(() => adminContext.consumeAdminEvent({ ...host } as never, data, "class", "target", actor.documentId));
    await assert.rejects(() => adminContext.consumeAdminEvent(host as never, {}, "class", "target", actor.documentId));
    await assert.rejects(() => adminContext.consumeAdminEvent(host as never, data, "class", "other", actor.documentId));
    await consume(); await assert.rejects(consume);
  });
  await assert.rejects(consume);
});

bothEngines("trusted administrative append and rollback", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_audit", { dialect });
  try {
    const host = runtime.strapi;
    const load = (name: string) => require(path.resolve(__dirname, `../../../dist/src/${name}`));
    const log = load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log");
    const context = load("lms/audit/admin-context") as typeof import("../src/lms/audit/admin-context");
    const user = await host.documents("api::idambox-user.idambox-user").create({ data: {
      username: "audit-admin", email: "audit-admin@example.test", accountStatus: "active", displayName: "Audit Admin", protected: false, grantsGeneration: 0,
    } });
    const lead = await host.documents("api::lms-enrolment.lms-enrolment").create({ data: {
      firstName: "Audit", lastName: "Applicant", contactEmail: "applicant@example.test", enrolmentStatus: "PENDING",
    } });
    const actor = await auditActor(host, user.documentId, { context, gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") });
    const input = { eventType: "ENROLMENT_REJECTED" as const, targetType: "enrolment", targetDocumentId: lead.documentId, userDocumentId: null,
      requestId: "12345678-1234-4234-8234-123456789abc", dedupeKey: "admin-audit-one", payload: { after: { lifecycleStatus: "REJECTED" } } };
    await t.test("subjectless and subjectful appends use stored actor and safe label", async () => {
      const row = await host.db.transaction(() => log.appendAdminEvent(host, actor, input));
      assert.equal(row.userId, null); assert.equal(row.userDocumentId, null);
      assert.equal((row.payload as { targetLabel: string }).targetLabel, "Audit Applicant");
      const subject = await host.db.transaction(() => log.appendAdminEvent(host, actor, { ...input, userDocumentId: user.documentId, dedupeKey: "subjectful" }));
      assert.equal(subject.userDocumentId, user.documentId);
    });
    await t.test("forged context, inactive actor, absent target and missing transaction refuse", async () => {
      await assert.rejects(() => log.appendAdminEvent(host, actor, input));
      await assert.rejects(() => host.db.transaction(() => log.appendAdminEvent(host, { ...actor }, input)));
      await assert.rejects(() => host.db.transaction(() => log.appendAdminEvent(host, actor, { ...input, targetDocumentId: "z".repeat(24) })));
      await host.documents("api::idambox-user.idambox-user").update({ documentId: user.documentId, data: { accountStatus: "inactive" } });
      await assert.rejects(() => host.db.transaction(() => log.appendAdminEvent(host, actor, input)));
      await host.documents("api::idambox-user.idambox-user").update({ documentId: user.documentId, data: { accountStatus: "active" } });
    });
    await t.test("append failure rolls back preceding domain changes and events", async () => {
      const before = await host.db.query("api::lms-event-log.lms-event-log").count();
      await assert.rejects(() => host.db.transaction(async () => {
        await host.documents("api::lms-enrolment.lms-enrolment").update({ documentId: lead.documentId, data: { firstName: "Changed" } });
        await log.appendAdminEvent(host, actor, { ...input, dedupeKey: "rollback-first" });
        await log.appendAdminEvent(host, actor, { ...input, dedupeKey: "rollback-second", payload: { credential: "SECRET" } });
      }));
      assert.equal((await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: lead.documentId } })).firstName, "Audit");
      assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), before);
    });
    await t.test("direct v2 and database/bulk/relation mutation remain forbidden", async () => {
      await assert.rejects(() => host.db.transaction(() => log.appendLmsEvent(host, { eventType: "CLASS_CREATED", occurredAt: new Date(), userDocumentId: null,
        actorDocumentId: user.documentId, actorRole: "LMS Administrator", sourceType: "class", targetType: "class", targetDocumentId: lead.documentId,
        schemaVersion: 2, dedupeKey: "forged", payload: { targetLabel: "Forged" } })));
      const uid = "api::lms-event-log.lms-event-log";
      const row = await host.db.query(uid).findOne({ where: { dedupeKey: input.dedupeKey } });
      for (const run of [() => host.documents(uid).update({ documentId: row.documentId, data: { payload: {} } } as never),
        () => host.db.query(uid).updateMany({ where: { id: row.id }, data: { reason: "changed" } }),
        () => host.db.query(uid).delete({ where: { id: row.id } }),
        () => host.db.entityManager.updateRelations(uid, row.id, { actor: { disconnect: [user.id] } })]) await assert.rejects(run);
    });
    await t.test("retention expires only record-opened strictly older than 24 months", async () => {
      const retention = load("lms/family/retention") as typeof import("../src/lms/family/retention");
      const now = new Date("2026-12-07T00:00:00Z");
      const cutoff = retention.retentionCutoff(now);
      const append = (key: string, eventType: string, at: Date) => log.appendLmsEvent(host, { eventType, occurredAt: at, userDocumentId: user.documentId,
        sourceType: "learner", sourceDocumentId: user.documentId, dedupeKey: key, payload: {} });
      const expired = await append("retention-expired", "LEARNER_RECORD_OPENED", new Date(cutoff.getTime() - 1));
      const boundary = await append("retention-boundary", "LEARNER_RECORD_OPENED", cutoff);
      const historical = await append("retention-other", "APPROVED", new Date("2020-01-01T00:00:00Z"));
      const centre = await host.db.transaction(() => log.appendAdminEvent(host, actor, { ...input, dedupeKey: "retention-centre" }));
      const meta = host.db.metadata.get("api::lms-event-log.lms-event-log");
      const column = (meta.attributes.occurredAt as { columnName: string }).columnName;
      // Disposable historical fixture, below immutable runtime writes; no production correction capability.
      await host.db.connection(meta.tableName).where({ id: centre.id }).update({ [column]: new Date("2020-01-01T00:00:00Z") });
      assert.equal(await retention.purgeExpiredAccessEvents(host, now), 1);
      const query = host.db.query("api::lms-event-log.lms-event-log");
      assert.equal(await query.findOne({ where: { id: expired.id } }), null);
      for (const row of [boundary, historical, centre]) assert.ok(await query.findOne({ where: { id: row.id } }));
      assert.equal(await retention.purgeExpiredAccessEvents(host, now), 0);
    });
  } finally { await runtime.close(); }
});
