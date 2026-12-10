import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { canonicalRequest, safeReplayOutcome } from "../src/lms/audit/replay";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { auditActor } from "./helpers/lms-admin-admission";

test("canonical digest input preserves values and rejects non-JSON; replay outcomes are references only", () => {
  assert.equal(canonicalRequest({ b: [2, { z: null, a: true }], a: 1 }), canonicalRequest({ a: 1, b: [2, { a: true, z: null }] }));
  assert.notEqual(canonicalRequest({ a: 1 }), canonicalRequest({ a: "1" }));
  for (const value of [undefined, NaN, { a: undefined }, new Date()]) assert.throws(() => canonicalRequest(value));
  for (const value of [{ token: "SECRET" }, { documentId: "bad" }, { status: { work: "SECRET" } }, { rowCount: -1 }, { eventIds: ["SECRET"] }]) {
    assert.throws(() => safeReplayOutcome(value as never));
  }
});

bothEngines("persistent administrative request replay", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("admin_replay", { dialect });
  try {
    const load = (name: string) => require(path.resolve(__dirname, `../../../dist/src/${name}`));
    const replay = load("lms/audit/replay") as typeof import("../src/lms/audit/replay");
    const context = load("lms/audit/admin-context") as typeof import("../src/lms/audit/admin-context");
    let host = runtime.strapi;
    const user = await host.documents("api::idambox-user.idambox-user").create({ data: {
      username: "replay-admin", email: "replay-admin@example.test", accountStatus: "active", displayName: "Replay Admin", protected: false, grantsGeneration: 0,
    } });
    const lead = await host.documents("api::lms-enrolment.lms-enrolment").create({ data: {
      firstName: "Original", lastName: "Applicant", contactEmail: "applicant@example.test", enrolmentStatus: "PENDING",
    } });
    const capture = (operation?: string) => auditActor(host, user.documentId, { context, gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, operation);
    let actor = await capture();
    const request = { requestId: "12345678-1234-4234-8234-123456789abc", body: { expectedUpdatedAt: "2026-01-01T00:00:00Z", reason: "request" }, target: { type: "enrolment", documentId: lead.documentId } };
    let changes = 0, versions = 0, admissions = 0, sends = 0, refuseAdmission = false, stale = false, failAppend = false;
    const handlers = () => ({
      admit: async () => { admissions++; if (refuseAdmission) throw new Error("eligibility refused"); },
      checkVersion: async () => { versions++; if (stale) throw new Error("stale version"); },
      mutate: async () => {
        changes++;
        await host.documents("api::lms-enrolment.lms-enrolment").update({ documentId: lead.documentId, data: { firstName: "Changed" } });
        return { outcome: { documentId: lead.documentId, status: "recorded" }, event: {
          eventType: "ENROLMENT_REJECTED" as const, targetType: "enrolment", targetDocumentId: lead.documentId, userDocumentId: null,
          payload: failAppend ? { token: "SECRET" } : { after: { lifecycleStatus: "REJECTED" } },
        } };
      },
      deliver: async () => { sends++; throw new Error("delivery unknown"); },
    });
    await t.test("parallel identical requests mutate/send once, changed body conflicts before stale checks", async () => {
      const results = await Promise.all([replay.runAdminRequest(host, actor, request, handlers()), replay.runAdminRequest(host, actor, request, handlers())]);
      assert.deepEqual(results.map(value => value.replayed).sort(), [false, true]);
      assert.deepEqual(results[0].outcome, results[1].outcome);
      assert.equal(changes, 1); assert.equal(versions, 1); assert.equal(sends, 1);
      stale = true;
      await assert.rejects(() => replay.runAdminRequest(host, actor, { ...request, body: { ...request.body, reason: "different" } }, handlers()), { status: 409 });
      assert.equal(versions, 1); assert.equal(changes, 1);
    });
    await t.test("restart replay occurs before stale version; current eligibility still required", async () => {
      host = await runtime.restart(); actor = await capture();
      const result = await replay.runAdminRequest(host, actor, request, handlers());
      assert.equal(result.replayed, true); assert.equal(versions, 1); assert.equal(sends, 1);
      refuseAdmission = true;
      await assert.rejects(() => replay.runAdminRequest(host, actor, request, handlers()), /eligibility refused/);
      refuseAdmission = false; assert.ok(admissions >= 4);
    });
    await t.test("operation and actor identities do not share replay", async () => {
      const otherOperation = await capture("GET:/api/v1/lms/admin/classes");
      await assert.rejects(() => replay.runAdminRequest(host, otherOperation, request, handlers()), /stale version/);
      const other = await host.documents("api::idambox-user.idambox-user").create({ data: {
        username: "replay-other", displayName: "Other Admin", email: "replay-other@example.test", accountStatus: "active", protected: false, grantsGeneration: 0,
      } });
      const otherActor = await auditActor(host, other.documentId, { context, gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") });
      await assert.rejects(() => replay.runAdminRequest(host, otherActor, request, handlers()), /stale version/);
    });
    await t.test("append failure rolls back mutation and leaves the request retryable", async () => {
      stale = false; failAppend = true;
      const newRequest = { ...request, requestId: "22345678-1234-4234-8234-123456789abc" };
      await host.documents("api::lms-enrolment.lms-enrolment").update({ documentId: lead.documentId, data: { firstName: "Rollback" } });
      const before = await host.db.query("api::lms-event-log.lms-event-log").count();
      await assert.rejects(() => replay.runAdminRequest(host, actor, newRequest, handlers()));
      assert.equal((await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: lead.documentId } })).firstName, "Rollback");
      assert.equal(await host.db.query("api::lms-event-log.lms-event-log").count(), before);
      failAppend = false;
      const success = await replay.runAdminRequest(host, actor, newRequest, handlers()); assert.equal(success.replayed, false);
      assert.equal((await replay.runAdminRequest(host, actor, newRequest, handlers())).replayed, true);
      assert.equal(sends, 2);
      // Only the original action has request metadata; delivery is an immutable separate event.
      const events = await host.db.query("api::lms-event-log.lms-event-log").findMany({ where: {} });
      assert.equal(events.filter(event => (event.payload as { _request?: unknown })._request).length, 2);
      assert.equal(events.length, 4);
      assert.equal(JSON.stringify(events).includes("SECRET"), false);
    });
  } finally { await runtime.close(); }
});
