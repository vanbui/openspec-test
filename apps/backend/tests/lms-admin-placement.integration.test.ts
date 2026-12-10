import assert from "node:assert/strict";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import { assertPlacementResponse } from "./helpers/lms-placement-response";
import type { AcademicContext } from "../src/lms/http/academic";

bothEngines("administrative placement candidates and enrolment-bound assignments", async (dialect, t) => {
  let runtime: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  let f: Awaited<ReturnType<typeof lifecycleFixture>> | undefined;
  try {
    runtime = await bootLmsDomainRuntime("admin_placement", { dialect });
    const host = runtime.strapi;
    f = await lifecycleFixture(host);
    const fixture = f;
    const service = f.load("lms/admin/placement/service") as typeof import("../src/lms/admin/placement/service");
    const reads = f.load("lms/admin/placement/reads") as typeof import("../src/lms/admin/placement/reads");
    const actor = await f.actor("placement_assignments");
    const test = (data: Record<string, unknown> = {}) => fixture.create(service.TEST, { title: "Safe placement candidate", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: fixture.subjectLevel.documentId, ...data });
    const input = (row: { updatedAt: string }, exam: { documentId: string }) => ({ ...fixture.input(row), testId: exam.documentId });
    const read = async (assignments: boolean, query: Record<string, string> = {}) => {
      let state: AcademicContext["state"] = {};
      await auditActor(host, fixture.admin.documentId, { context: fixture.load("lms/audit/admin-context"), gate: fixture.load("platform/function-api-gate"), scope: fixture.load("policies/lms-record-scope") },
        `GET:/api/v1/lms/admin/${assignments ? "placement_assignments" : "placement_tests"}`, value => { state = value; });
      return reads.servePlacementRead(host, { state, query, request: {} } as AcademicContext, assignments);
    };
    await t.test("MODULE/OFFLINE excluded before count/page; safe matching subject candidates and historical entrance projection", async () => {
      const online = await test(), offline = await test({ deliveryMode: "OFFLINE" });
      const module = await f!.create("api::lms-module.lms-module", { title: "Module", moduleType: "TEST", orderIndex: 1, lmsClass: f!.cls.documentId });
      const moduleTest = await f!.create(service.TEST, { title: "Module test", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId });
      const list = await read(false, { subjectLevelId: f!.subjectLevel.documentId, pageSize: "1" });
      assert.equal(list.pagination.total, 1); assert.equal(list.data.length, 1); assert.equal(list.data[0].documentId, online.documentId);
      assert.deepEqual(Object.keys(list.data[0]).sort(), ["documentId", "subjectLevel", "title"]);
      const row = await f!.waitlist();
      const historic = await f!.create(service.ASSIGNMENT, { student: row.provisionedUser.documentId, onlineTest: online.documentId });
      await f!.create(service.ASSIGNMENT, { student: row.provisionedUser.documentId, onlineTest: offline.documentId });
      const moduleAssignment = await f!.create(service.ASSIGNMENT, { student: row.provisionedUser.documentId, onlineTest: moduleTest.documentId });
      const beforeModule = await host.db.query(service.ASSIGNMENT).findOne({ where: { documentId: moduleAssignment.documentId } });
      const beforeTokens = await host.db.query("api::lms-exam-attempt-token.lms-exam-attempt-token").count();
      await assert.rejects(reads.placementAssignmentDto(host, moduleAssignment.documentId), { status: 404 });
      await assert.rejects(read(true, { testId: moduleTest.documentId }), { status: 404 });
      for (const [operation, run] of [["POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/exam_link", service.sendAdminPlacementLink],
        [service.REVOKE_OPERATION, service.revokeAdminPlacement]] as const) {
        const moduleActor = await auditActor(host, f!.admin.documentId, { context: f!.load("lms/audit/admin-context"), gate: f!.load("platform/function-api-gate"), scope: f!.load("policies/lms-record-scope") }, operation, undefined, { assignmentId: moduleAssignment.documentId });
        const decision = f!.input(moduleAssignment);
        const { reason: _reason, ...send } = decision;
        await assert.rejects(run(host, moduleActor, moduleAssignment.documentId, operation.endsWith("/exam_link") ? send as typeof decision : decision), { status: 404 });
      }
      assert.deepEqual(await host.db.query(service.ASSIGNMENT).findOne({ where: { documentId: moduleAssignment.documentId } }), beforeModule);
      assert.equal(await host.db.query("api::lms-exam-attempt-token.lms-exam-attempt-token").count(), beforeTokens);
      const assignments = await read(true, { pageSize: "1" });
      assert.equal(assignments.pagination.total, 1);
      const dto = await reads.placementAssignmentDto(host, historic.documentId);
      assert.equal(dto.enrolmentId, null); assert.equal(dto.purpose, "ENTRANCE"); assert.equal(dto.attempt, "NONE"); assert.equal(dto.result, null);
      for (const field of ["questions", "answers", "score", "tokenHash", "expiresAt", "email", "studentTestKey"]) assert.equal(JSON.stringify(dto).includes(`"${field}"`), false);
      await assert.rejects(service.assignAdminPlacement(host, actor, row.documentId, input(row, online)), { code: "DUPLICATE_ASSIGNMENT" });
      for (const exam of [offline, moduleTest]) await assert.rejects(service.assignAdminPlacement(host, actor, row.documentId, input(row, exam)), { code: "INVALID_PLACEMENT_TEST" });
    });
    await t.test("assignment, row and event commit atomically; replay and duplicate refuse reset", async () => {
      const row = await f!.waitlist(), exam = await test(), body = input(row, exam);
      const simultaneous = await Promise.all([service.assignAdminPlacement(host, actor, row.documentId, body), service.assignAdminPlacement(host, actor, row.documentId, body)]);
      assert.deepEqual(simultaneous.map(result => result.replayed).sort(), [false, true]);
      const result = simultaneous[0];
      assert.equal((await service.assignAdminPlacement(host, actor, row.documentId, body)).replayed, true);
      await assert.rejects(service.assignAdminPlacement(host, actor, row.documentId, { ...body, reason: "Different digest" }), { code: "REQUEST_REPLAY_CONFLICT" });
      const stored = await f!.read(row.documentId), dto = await reads.placementAssignmentDto(host, String(result.outcome.assignmentId));
      assert.equal(stored.lifecycleStatus, "PLACEMENT"); assert.equal(stored.placementAssignment.documentId, dto.documentId);
      assert.equal(dto.enrolmentId, row.documentId); assert.equal(dto.purpose, "PLACEMENT");
      assert.equal(stored.waitlistedAt, row.waitlistedAt); assert.deepEqual(stored.pendingContacts, row.pendingContacts);
      const events = await host.db.query("api::lms-event-log.lms-event-log").findMany({ where: { targetDocumentId: row.documentId, eventType: "PLACEMENT_ASSIGNED" }, populate: ["actor"] });
      assert.equal(events.length, 1); assert.equal(events[0].actor.documentId, actor.documentId);
      assert.equal(events[0].actorRole, "LMS Administrator"); assert.equal(events[0].correlationId, body.requestId);
      assert.equal(events[0].targetType, "enrolment"); assert.equal(events[0].userDocumentId, row.provisionedUser.documentId);
      assert.equal(await host.db.query("api::lms-exam-attempt-token.lms-exam-attempt-token").count({ where: { assignment: { documentId: dto.documentId } } }), 0);
      await assert.rejects(service.assignAdminPlacement(host, actor, row.documentId, { ...body, requestId: f!.input(stored).requestId, expectedUpdatedAt: stored.updatedAt }), { code: "INVALID_TRANSITION" });
    });
    for (const persona of ["Administrator One", "Administrator Two"]) for (const equality of ["person", "email"]) await t.test(`${persona}: ${equality} self target refuses before any effect`, async () => {
      const self = await f!.serviceAdministrator(persona, `placement-${persona.replace(/ /g, "-")}-${equality}@example.test`);
      const row = await f!.waitlist(), exam = await test();
      if (equality === "person") await f!.link(row, "provisionedUser", self);
      else await f!.inject(f!.LEAD, row, { contactEmail: `PLACEMENT-${persona.replace(/ /g, "-")}-${equality}@EXAMPLE.TEST` });
      const own = await f!.actor("placement_assignments", self), before = await f!.read(row.documentId), events = await f!.events(row.documentId), count = await host.db.query(service.ASSIGNMENT).count();
      await assert.rejects(service.assignAdminPlacement(host, own, row.documentId, input(before, exam)), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
      assert.deepEqual(await f!.read(row.documentId), before); assert.deepEqual(await f!.events(row.documentId), events);
      assert.equal(await host.db.query(service.ASSIGNMENT).count(), count);
      const other = await f!.waitlist(); await service.assignAdminPlacement(host, own, other.documentId, input(other, exam));
    });
    await t.test("unprovisioned, no-own-email, inactive learner, mismatched subject and submitted attempt refuse", async () => {
      const exam = await test();
      const lead = await f!.create(f!.LEAD, { firstName: "Applicant", lastName: "Lead", contactEmail: "placement-applicant@example.test", campus: f!.campus.documentId });
      await assert.rejects(service.assignAdminPlacement(host, actor, lead.documentId, input(lead, exam)), { code: "INVALID_TRANSITION" });
      for (const variation of ["email", "inactive", "subject", "attempt"]) {
        const row = await f!.waitlist();
        if (variation === "email") await f!.inject(f!.LEAD, row, { childHasOwnEmail: false });
        if (variation === "inactive") await f!.inject(f!.USER, row.provisionedUser, { accountStatus: "inactive" });
        if (variation === "subject") {
          const subject = await f!.create("api::lms-subject.lms-subject", { name: "Different placement subject" });
          const level = await f!.create("api::lms-level.lms-level", { name: "Different placement level", value: 100 });
          const pair = await f!.create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: level.documentId });
          await f!.link(row, "subjectLevel", pair);
        }
        if (variation === "attempt") {
          const attempt = await f!.create("api::lms-online-test-attempt.lms-online-test-attempt", { student: row.provisionedUser.documentId, onlineTest: exam.documentId, attemptSource: "ONLINE", startedAt: new Date().toISOString() });
          const meta = host.db.metadata.get("api::lms-online-test-attempt.lms-online-test-attempt");
          await host.db.connection(meta.tableName).where("id", attempt.id).update({
            [(meta.attributes.attemptStatus as { columnName: string }).columnName]: "SUBMITTED",
            [(meta.attributes.submittedAt as { columnName: string }).columnName]: new Date().toISOString(),
          });
        }
        const before = await f!.read(row.documentId), events = await f!.events(row.documentId);
        await assert.rejects(service.assignAdminPlacement(host, actor, row.documentId, input(before, exam)), { code: variation === "subject" ? "INVALID_PLACEMENT_TEST" : variation === "attempt" ? "DUPLICATE_ASSIGNMENT" : "INVALID_TRANSITION" });
        assert.deepEqual(await f!.read(row.documentId), before); assert.deepEqual(await f!.events(row.documentId), events);
      }
    });
    await t.test("simultaneous administrators assign once; append failure rolls back assignment and row", async () => {
      const row = await f!.waitlist(), exam = await test();
      const peer = await f!.serviceAdministrator("Administrator Two", "placement-race@example.test"), other = await f!.actor("placement_assignments", peer);
      const results = await Promise.allSettled([actor, other].map(who => service.assignAdminPlacement(host, who, row.documentId, input(row, exam))));
      assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
      assert.equal(await host.db.query(service.ASSIGNMENT).count({ where: { enrolment: { documentId: row.documentId } } }), 1);
      const candidate = await f!.waitlist(), before = await f!.read(candidate.documentId), events = await f!.events(candidate.documentId), original = f!.writer.appendAdminEvent;
      f!.writer.appendAdminEvent = async () => { throw new Error("placement append refused"); };
      try { await assert.rejects(service.assignAdminPlacement(host, actor, candidate.documentId, input(candidate, exam)), /placement append refused/); }
      finally { f!.writer.appendAdminEvent = original; }
      assert.deepEqual(await f!.read(candidate.documentId), before); assert.deepEqual(await f!.events(candidate.documentId), events);
      assert.equal(await host.db.query(service.ASSIGNMENT).count({ where: { student: { documentId: candidate.provisionedUser.documentId }, onlineTest: { documentId: exam.documentId } } }), 0);
    });
    await t.test("no raw association bypass through update, bulk or either relation-manager side", async () => {
      const row = await f!.waitlist(), exam = await test();
      const result = await service.assignAdminPlacement(host, actor, row.documentId, input(row, exam));
      const assignment = await host.db.query(service.ASSIGNMENT).findOne({ where: { documentId: result.outcome.assignmentId }, populate: ["enrolment"] });
      for (const data of [{ purpose: "ENTRANCE" }, { enrolment: null }, { revokedAt: new Date().toISOString() }]) {
        await assert.rejects(host.db.query(service.ASSIGNMENT).update({ where: { id: assignment.id }, data }));
        await assert.rejects(host.db.query(service.ASSIGNMENT).updateMany({ where: { id: assignment.id }, data }));
        await assert.rejects(host.documents(service.ASSIGNMENT).update({ documentId: assignment.documentId, data } as never));
      }
      await assert.rejects(host.db.query(service.ASSIGNMENT).createMany({ data: [{ studentTestKey: "forged", purpose: "PLACEMENT", assignedAt: new Date().toISOString() }] }));
      for (const data of [{ lifecycleStatus: "WAITLIST" }, { placementAssignment: null }]) {
        await assert.rejects(host.documents(f!.LEAD as never).update({ documentId: row.documentId, data } as never));
        await assert.rejects(host.db.query(f!.LEAD).update({ where: { id: row.id }, data }));
        await assert.rejects(host.db.query(f!.LEAD).updateMany({ where: { id: row.id }, data }));
      }
      const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
      for (const method of ["attachRelations", "updateRelations"]) {
        await assert.rejects(manager[method](service.ASSIGNMENT, assignment.id, { enrolment: null }));
        await assert.rejects(manager[method](f!.LEAD, row.id, { placementAssignment: null }));
      }
      assert.equal((await host.db.query(service.ASSIGNMENT).findOne({ where: { id: assignment.id }, populate: ["enrolment"] })).enrolment.documentId, row.documentId);
      assert.equal((await f!.read(row.documentId)).placementAssignment.documentId, assignment.documentId);
    });
  } finally { f?.restore(); await runtime?.close(); }
});

bothEngines("placement send: authenticated actor, replay, throttle and self targets", async (dialect, t) => {
  let runtime: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  let f: Awaited<ReturnType<typeof import("./helpers/lms-admin-exam-fixture").adminExamFixture>> | undefined;
  try {
    runtime = await bootLmsDomainRuntime("admin_placement_send", { dialect });
    const { adminExamFixture } = await import("./helpers/lms-admin-exam-fixture");
    f = await adminExamFixture(runtime.strapi);
    const fixture = f, host = runtime.strapi, actor = await f.actor();
    const config = { publicUrl: "https://lms.example.test", ttlHours: 48 };
    let sends = 0, token = "";
    const mailer = { send: async (message: { text: string }) => { sends++; token = message.text.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1]; return { ok: true as const, provider: "resend" as const }; } };
    await t.test("actual issued capability, assignment W, sender, throttle, replay and changed digest", async () => {
      const { assignment, lead } = await fixture.make(), body = fixture.input(assignment), before = sends;
      await assert.rejects(fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, { ...body, expectedUpdatedAt: "2000-01-01T00:00:00.000Z" }, { config, mailer }), { code: "STALE_WRITE" });
      const results = await Promise.all([1, 2].map(() => fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, body, { config, mailer })));
      assert.equal(sends, before + 1);
      assert.ok(results.some(result => result.data.delivery === "sent"));
      const replay = await fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, body, { config, mailer });
      assert.equal(replay.data.delivery, "sent"); assert.equal(sends, before + 1);
      assert.equal((await fixture.tokens.resolveExamToken(host, token)).assignmentDocumentId, assignment.documentId);
      const stored = await host.db.query(fixture.service.ASSIGNMENT).findOne({ where: { id: assignment.id } });
      assert.equal(stored.sendCount, 1); assert.equal(stored.lastSentBy, null);
      assert.notEqual(new Date(stored.updatedAt).getTime(), new Date(assignment.updatedAt).getTime());
      await assert.rejects(fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, fixture.input(stored), { config, mailer }), { status: 429 });
      await assert.rejects(fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, { ...body, expectedUpdatedAt: new Date(stored.updatedAt).toISOString() }, { config, mailer }), { code: "REQUEST_REPLAY_CONFLICT" });
      const events = await host.db.query("api::lms-event-log.lms-event-log").findMany({ where: { targetType: "placement", targetDocumentId: assignment.documentId }, populate: ["actor"], orderBy: { id: "asc" } });
      assert.deepEqual(events.map(event => event.eventType), ["PLACEMENT_LINK_REQUESTED", "PLACEMENT_LINK_SENT"]);
      for (const event of events) assert.equal(event.actor.documentId, actor.documentId);
      const evidence = JSON.stringify({ results, events });
      for (const secret of [token, fixture.tokens.hashExamToken(token), '"tokenHash"', '"storageKey"']) assert.equal(evidence.includes(secret), false);
      assert.deepEqual((await fixture.read(lead.documentId)).pendingContacts, lead.pendingContacts);
    });
    await t.test("request append failure rolls back issuance before delivery", async () => {
      const { assignment } = await fixture.make(), before = sends, append = fixture.writer.appendAdminEvent;
      fixture.writer.appendAdminEvent = async () => { throw new Error("requested append refused"); };
      try { await assert.rejects(fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, fixture.input(assignment), { config, mailer }), /requested append refused/); }
      finally { fixture.writer.appendAdminEvent = append; }
      assert.equal(sends, before); assert.deepEqual(await fixture.events(assignment.documentId), []);
      assert.equal(await host.db.query(fixture.tokens.EXAM_TOKEN_UID).count({ where: { assignment: { id: assignment.id } } }), 0);
      assert.equal((await host.db.query(fixture.service.ASSIGNMENT).findOne({ where: { id: assignment.id } })).sendCount, 0);
    });
    await t.test("unknown delivery and failed outcome append are durable and never resend", async () => {
      const { assignment } = await fixture.make(), body = fixture.input(assignment);
      let attempts = 0;
      const unknown = { send: async () => { attempts++; throw new Error("transport with secret suppressed"); } };
      const append = fixture.writer.appendAdminEvent;
      fixture.writer.appendAdminEvent = async (...args: Parameters<typeof append>) => {
        if (args[2].eventType === "PLACEMENT_LINK_FAILED") throw new Error("outcome unavailable");
        return append(...args);
      };
      try {
        assert.equal((await fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, body, { config, mailer: unknown })).data.delivery, "failed");
      } finally { fixture.writer.appendAdminEvent = append; }
      assert.equal((await fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, body, { config, mailer })).data.delivery, "failed");
      assert.equal(attempts, 1);
      const events = await fixture.events(assignment.documentId);
      assert.equal(events.length, 1); assert.equal(events[0].payload._request.delivery, "unknown");
    });
    await t.test("stub, unconfigured and failed sends record safe outcomes without contact", async () => {
      for (const provider of ["stub", "unconfigured", "resend"] as const) {
        const { assignment, lead } = await fixture.make();
        const result = await fixture.service.sendAdminPlacementLink(host, actor, assignment.documentId, fixture.input(assignment), {
          config, mailer: { send: async () => ({ ok: provider === "stub", provider, ...(provider === "unconfigured" ? { errorName: "MAIL_NOT_CONFIGURED" as const } : {}) }) },
        });
        assert.equal(result.data.delivery, provider === "resend" ? "failed" : "not-configured");
        assert.deepEqual((await fixture.read(lead.documentId)).pendingContacts, lead.pendingContacts);
        assert.deepEqual((await fixture.events(assignment.documentId)).map(event => event.eventType), ["PLACEMENT_LINK_REQUESTED", "PLACEMENT_LINK_FAILED"]);
      }
    });
    for (const persona of ["Administrator One", "Administrator Two"]) for (const equality of ["person", "email"]) await t.test(`send ${persona} ${equality}: self refuses; other person succeeds`, async () => {
      const self = await fixture.serviceAdministrator(persona, `send-${persona.replace(/ /g, "-")}-${equality}@example.test`), own = await fixture.actor(self);
      const { assignment, lead } = await fixture.make();
      if (equality === "person") await fixture.link(lead, "provisionedUser", self);
      else await fixture.inject(fixture.LEAD, lead, { contactEmail: `SEND-${persona.replace(/ /g, "-")}-${equality}@EXAMPLE.TEST` });
      const before = sends, events = await fixture.events(assignment.documentId), leadBefore = await fixture.read(lead.documentId), assignmentBefore = await host.db.query(fixture.service.ASSIGNMENT).findOne({ where: { id: assignment.id } });
      await assert.rejects(fixture.service.sendAdminPlacementLink(host, own, assignment.documentId, fixture.input(assignment), { config, mailer }), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
      assert.equal(sends, before); assert.deepEqual(await fixture.events(assignment.documentId), events);
      assert.deepEqual(await fixture.read(lead.documentId), leadBefore);
      assert.deepEqual(await host.db.query(fixture.service.ASSIGNMENT).findOne({ where: { id: assignment.id } }), assignmentBefore);
      assert.equal(await host.db.query(fixture.tokens.EXAM_TOKEN_UID).count({ where: { assignment: { id: assignment.id } } }), 0);
      const other = await fixture.make();
      assert.equal((await fixture.service.sendAdminPlacementLink(host, own, other.assignment.documentId, fixture.input(other.assignment), { config, mailer })).data.delivery, "sent");
    });
  } finally { f?.restore(); await runtime?.close(); }
});

bothEngines("placement revoke and completion preserve history and require explicit human placement", async (dialect, t) => {
  let runtime: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  let fixture: Awaited<ReturnType<typeof import("./helpers/lms-admin-exam-fixture").adminExamFixture>> | undefined;
  try {
    runtime = await bootLmsDomainRuntime("placement_decisions", { dialect });
    fixture = await (await import("./helpers/lms-admin-exam-fixture")).adminExamFixture(runtime.strapi);
    const f = fixture, host = runtime.strapi, service = f.service;
    const decide = async (complete: boolean, item: Awaited<ReturnType<typeof f.make>>, actor?: Awaited<ReturnType<typeof f.decisionActor>>, body?: ReturnType<typeof f.lifecycleInput>) => {
      const current = await f.snapshot(item.lead.documentId, item.assignment.documentId);
      return complete ? service.completeAdminPlacement(host, actor ?? await f.decisionActor(true), item.lead.documentId,
        { ...(body ?? f.lifecycleInput(current.lead)), assignmentId: item.assignment.documentId })
        : service.revokeAdminPlacement(host, actor ?? await f.decisionActor(false), item.assignment.documentId, body ?? f.lifecycleInput(current.assignment));
    };
    for (const complete of [false, true]) {
      await t.test(`${complete ? "complete" : "revoke"}: version, replay, target, no membership/contact or work reset`, async () => {
        const item = await f.make(), clear = await f.issue(item.assignment);
        await f.examAction(clear, "start-exam-attempt");
        if (complete) await f.examAction(clear, "submit-exam-attempt");
        const before = await f.snapshot(item.lead.documentId, item.assignment.documentId), actor = await f.decisionActor(complete);
        const body = f.lifecycleInput(complete ? before.lead : before.assignment);
        await assert.rejects(decide(complete, item, actor, { ...body, expectedUpdatedAt: "2000-01-01T00:00:00.000Z" }), { code: "STALE_WRITE" });
        assert.deepEqual(await f.snapshot(item.lead.documentId, item.assignment.documentId), before);
        const results = await Promise.all([decide(complete, item, actor, body), decide(complete, item, actor, body)]);
        assert.deepEqual(results.map(result => result.replayed).sort(), [false, true]);
        await assert.rejects(decide(complete, item, actor, { ...body, reason: "Changed digest." }), { code: "REQUEST_REPLAY_CONFLICT" });
        const after = await f.snapshot(item.lead.documentId, item.assignment.documentId);
        assert.equal(after.lead.lifecycleStatus, "WAITLIST"); assert.equal(after.lead.lmsClass, null);
        assert.equal(after.lead.placementAssignment.documentId, item.assignment.documentId);
        assert.deepEqual(after.lead.pendingContacts, before.lead.pendingContacts); assert.equal(after.lead.waitlistedAt, before.lead.waitlistedAt);
        assert.deepEqual(after.attempts, before.attempts);
        assert.equal(await host.db.query(f.CLASS).count({ where: { students: { documentId: item.lead.provisionedUser.documentId } } }), 0);
        if (complete) { assert.deepEqual(after.assignment, before.assignment); assert.deepEqual(after.tokens, before.tokens); }
        else { assert.ok(after.assignment.revokedAt); assert.equal(after.assignment.revokedBy ?? null, null); await assert.rejects(f.tokens.resolveExamToken(host, clear), { status: 404 }); }
        const events = after.events.filter(event => event.correlationId === body.requestId);
        assert.equal(events.length, 1); assert.equal(events[0].targetDocumentId, complete ? item.lead.documentId : item.assignment.documentId);
        assert.equal(events[0].targetType, complete ? "enrolment" : "placement");
        assert.equal(events[0].eventType, complete ? "PLACEMENT_COMPLETED" : "PLACEMENT_REVOKED");
        // Placement DTO includes only the released summary, never provisional results or answers.
        const dto = await (f.load("lms/admin/placement/reads") as typeof import("../src/lms/admin/placement/reads")).placementAssignmentDto(host, item.assignment.documentId);
        assert.equal(dto.attempt, complete ? "SUBMITTED" : "IN_PROGRESS");
        assertPlacementResponse(dto, [clear, f.tokens.hashExamToken(clear), ...before.attempts.map(attempt => attempt.documentId)]);
        if (!complete) assert.equal(dto.result, null);
        await assert.rejects(decide(complete, item), { code: "INVALID_TRANSITION" });
      });
      for (const persona of ["Administrator One", "Administrator Two"]) for (const equality of ["person", "email"]) await t.test(`${complete ? "complete" : "revoke"}: ${persona} ${equality} self refusal and other-person success`, async () => {
        const email = `${complete ? "complete" : "revoke"}-${persona.replace(/ /g, "-")}-${equality}@example.test`;
        const self = await f.serviceAdministrator(persona, email), item = await f.make(), clear = await f.issue(item.assignment);
        if (complete) { await f.examAction(clear, "start-exam-attempt"); await f.examAction(clear, "submit-exam-attempt"); }
        if (equality === "person") await f.link(item.lead, "provisionedUser", self);
        else await f.inject(f.LEAD, item.lead, { contactEmail: ` ${email.toUpperCase()} ` });
        const before = await f.snapshot(item.lead.documentId, item.assignment.documentId), actor = await f.decisionActor(complete, self);
        await assert.rejects(decide(complete, item, actor), { status: 409, code: "SELF_ADMINISTRATION_REFUSED" });
        assert.deepEqual(await f.snapshot(item.lead.documentId, item.assignment.documentId), before);
        const other = await f.make();
        if (complete) { const token = await f.issue(other.assignment); await f.examAction(token, "start-exam-attempt"); await f.examAction(token, "submit-exam-attempt"); }
        await decide(complete, other, actor);
        assert.equal((await f.read(other.lead.documentId)).lifecycleStatus, "WAITLIST");
      });
      await t.test(`${complete ? "complete" : "revoke"}: append failure leaves no lifecycle, capability, contact or event writes`, async () => {
        const item = await f.make(), token = await f.issue(item.assignment);
        if (complete) { await f.examAction(token, "start-exam-attempt"); await f.examAction(token, "submit-exam-attempt"); }
        const before = await f.snapshot(item.lead.documentId, item.assignment.documentId), append = f.writer.appendAdminEvent;
        f.writer.appendAdminEvent = async () => { throw new Error("decision append refused"); };
        try { await assert.rejects(decide(complete, item), /decision append refused/); }
        finally { f.writer.appendAdminEvent = append; }
        assert.deepEqual(await f.snapshot(item.lead.documentId, item.assignment.documentId), before);
      });
    }
    await t.test("completion requires the current eligible row-associated submitted attempt", async () => {
      for (const variation of ["none", "in-progress", "foreign", "binding", "revoked", "subject", "offline", "inactive"]) {
        const item = await f.make(), token = await f.issue(item.assignment);
        if (variation !== "none") await f.examAction(token, "start-exam-attempt");
        if (!["none", "in-progress"].includes(variation)) await f.examAction(token, "submit-exam-attempt");
        if (variation === "binding") await f.inject(service.ASSIGNMENT, item.assignment, { purpose: "ENTRANCE" });
        if (variation === "revoked") await f.inject(service.ASSIGNMENT, item.assignment, { revokedAt: new Date().toISOString() });
        if (variation === "inactive") await f.inject(f.USER, item.lead.provisionedUser, { accountStatus: "inactive" });
        if (variation === "offline") await f.inject(service.TEST, item.exam, { deliveryMode: "OFFLINE" });
        if (variation === "subject") await f.link(item.lead, "subjectLevel", { id: (await f.create("api::lms-subject-level.lms-subject-level", {
          subject: (await f.create("api::lms-subject.lms-subject", { name: "Other subject" })).documentId,
          level: (await f.create("api::lms-level.lms-level", { name: "Other level", value: 101 })).documentId,
        })).id });
        const before = await f.snapshot(item.lead.documentId, item.assignment.documentId);
        await assert.rejects(service.completeAdminPlacement(host, await f.decisionActor(true), item.lead.documentId, {
          ...f.lifecycleInput(before.lead), assignmentId: variation === "foreign" ? (await f.make()).assignment.documentId : item.assignment.documentId,
        }), { status: 409 });
        assert.deepEqual(await f.snapshot(item.lead.documentId, item.assignment.documentId), before);
      }
    });
    await t.test("result is row-bound and released only for a scored submitted attempt", async () => {
      const reads = f.load("lms/admin/placement/reads") as typeof import("../src/lms/admin/placement/reads");
      const item = await f.make(), clear = await f.issue(item.assignment);
      const dto = () => reads.placementAssignmentDto(host, item.assignment.documentId);
      assert.equal((await dto()).attempt, "NONE"); assert.equal((await dto()).result, null);
      await f.examAction(clear, "start-exam-attempt");
      const uid = "api::lms-online-test-attempt.lms-online-test-attempt";
      const attempt = await host.db.query(uid).findOne({ where: { studentTestKey: item.assignment.studentTestKey } });
      assert.ok(attempt);
      const meta = host.db.metadata.get(uid);
      const setAttempt = (data: Record<string, unknown>) => host.db.connection(meta.tableName).where("id", attempt.id).update(
        // Datetime columns take a Date: a raw ISO string loses its zone in a PostgreSQL timestamp column and reads back host-shifted.
        Object.fromEntries(Object.entries(data).map(([key, value]) => [(meta.attributes[key] as { columnName: string; type?: string }).columnName,
          (meta.attributes[key] as { type?: string }).type === "datetime" && typeof value === "string" ? new Date(value) : value])));
      const submittedAt = "2026-12-10T01:02:03.000Z";
      const secrets = [clear, f.tokens.hashExamToken(clear), attempt.documentId];
      const check = async (status: string, result: unknown) => {
        const value = await dto();
        assert.equal(value.attempt, status); assert.deepEqual(value.result, result);
        assertPlacementResponse(value, secrets);
        let state: AcademicContext["state"] = {};
        await auditActor(host, f.admin.documentId, { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") },
          "GET:/api/v1/lms/admin/placement_assignments", value => { state = value; });
        const page = await reads.servePlacementRead(host, { state, query: { enrolmentId: item.lead.documentId }, request: {} } as AcademicContext, true);
        assert.equal(page.data.length, 1); assert.deepEqual(page.data[0], value); assertPlacementResponse(page, secrets);
      };
      // A stored provisional score must never escape.
      await setAttempt({ attemptStatus: "IN_PROGRESS", score: 72.5, submittedAt });
      await check("IN_PROGRESS", null);
      await setAttempt({ attemptStatus: "SUBMITTED", score: null, submittedAt });
      await check("SUBMITTED", null);
      await setAttempt({ score: 72.5, submittedAt: null });
      await check("SUBMITTED", null);
      await setAttempt({ score: 0, submittedAt });
      await check("SUBMITTED", { score: 0, maxScore: 100, submittedAt });
      await setAttempt({ score: 72.5 });
      await check("SUBMITTED", { score: 73, maxScore: 100, submittedAt });
      // A different assignment for the same learner carries a different result.
      const other = await f.make(item.lead.provisionedUser), otherClear = await f.issue(other.assignment);
      await f.examAction(otherClear, "start-exam-attempt");
      await f.examAction(otherClear, "submit-exam-attempt");
      assert.equal((await reads.placementAssignmentDto(host, other.assignment.documentId)).result?.score, 0);
      await check("SUBMITTED", { score: 73, maxScore: 100, submittedAt });
      await decide(false, item);
      assert.ok((await dto()).revokedAt);
      await check("SUBMITTED", { score: 73, maxScore: 100, submittedAt });
      // Revocation cannot release work submitted later, even if a corrupt stored row says SUBMITTED.
      await setAttempt({ submittedAt: new Date(new Date(String((await dto()).revokedAt)).getTime() + 1000).toISOString() });
      await check("SUBMITTED", null);
      const revoked = await f.make(), revokedClear = await f.issue(revoked.assignment);
      await decide(false, revoked);
      assert.equal((await reads.placementAssignmentDto(host, revoked.assignment.documentId)).result, null);
      await assert.rejects(f.tokens.resolveExamToken(host, revokedClear), { status: 404 });
    });
    await t.test("revoke after submission preserves submitted attempt and result", async () => {
      const item = await f.make(), clear = await f.issue(item.assignment);
      await f.examAction(clear, "start-exam-attempt"); await f.examAction(clear, "submit-exam-attempt");
      const before = await f.snapshot(item.lead.documentId, item.assignment.documentId);
      await decide(false, item);
      assert.deepEqual((await f.snapshot(item.lead.documentId, item.assignment.documentId)).attempts, before.attempts);
    });
  } finally { fixture?.restore(); await runtime?.close(); }
});
