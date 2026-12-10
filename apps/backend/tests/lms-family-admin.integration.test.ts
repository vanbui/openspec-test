import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";

// Phase 21-10 retires operational routes, retaining direct history until 21-23.
const USER = "api::idambox-user.idambox-user";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
const EVENT = "api::lms-event-log.lms-event-log";
const LINK = "api::lms-guardian-link.lms-guardian-link";
type Row = { id: number; documentId: string; [key: string]: unknown };

test("family operations are retired; direct history, trusted primitives, read dedupe and retention remain", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_family_admin");
  const { strapi } = runtime;
  try {
    const admin = require(`${strapi.dirs.dist.root}/src/lms/family/admin.js`) as typeof import("../src/lms/family/admin");
    const retention = require(`${strapi.dirs.dist.root}/src/lms/family/retention.js`) as typeof import("../src/lms/family/retention");
    const { appendLearnerRecordOpened } = require(`${strapi.dirs.dist.root}/src/lms/family/access-events.js`) as typeof import("../src/lms/family/access-events");
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const one = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const jane = await query(USER).findOne({ where: { email: "jane.doe@idambox.com" } }) as Row;
    const operator = await query("admin::user").create({ data: { firstname: "Centre", lastname: "Staff", email: "centre-staff@example.test", isActive: true } }) as { id: number };
    if (!await query(PROFILE).findOne({ where: { idamboxUser: { documentId: one.documentId } } })) {
      await strapi.documents(PROFILE as never).create({ data: { idamboxUser: one.documentId, enrolmentSource: "MANUAL" } } as never);
    }

    const { assignParentRole, linkGuardian, revokeGuardianLink } = require(`${strapi.dirs.dist.root}/src/lms/family/links.js`) as typeof import("../src/lms/family/links");
    const { recordConsent } = require(`${strapi.dirs.dist.root}/src/lms/family/consents.js`) as typeof import("../src/lms/family/consents");
    // Historical evidence is prepared only through the trusted services, never through a retired route or raw write.
    await assignParentRole(strapi, jane.documentId);
    await linkGuardian(strapi, { guardian: jane.documentId, student: one.documentId, relationship: "GUARDIAN", source: "CENTRE",
      actorDocumentId: null, actorRole: "CentreStaff", adminUserId: operator.id });
    const link = await query(LINK).findOne({ where: { guardian: { documentId: jane.documentId }, student: { documentId: one.documentId }, status: "ACTIVE" } }) as Row;
    const linkId = link.documentId;
    await recordConsent(strapi, { student: one.documentId, kind: "MEDIA", status: "GIVEN", via: "CENTRE", note: "Retained paper evidence",
      actorDocumentId: null, actorRole: "CentreStaff", adminUserId: operator.id });
    const role = await query("admin::role").create({ data: { name: "Family retirement", code: "family-retirement" } }) as Row;
    // Even a stored historical permission cannot restore the retired operational routes.
    for (const action of ["admin::lms.families.manage", admin.HISTORY_ACTION]) {
      await query("admin::permission").create({ data: { action, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    }
    await query("admin::user").update({ where: { id: operator.id }, data: { roles: [role.id] } });
    const refresh = await strapi.sessionManager("admin").generateRefreshToken(String(operator.id), "family-retirement", { type: "session" });
    const access = await strapi.sessionManager("admin").generateAccessToken(refresh.token);
    assert.ok("token" in access);
    const headers = { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" };

    await t.test("each direct retired family route is refused without changing family, identity or audit evidence", async () => {
      const snapshot = async () => {
        const result: Record<string, unknown> = {};
        for (const uid of [USER, PROFILE, LINK, "api::lms-learner-consent.lms-learner-consent", EVENT, "api::role.role"]) {
          result[uid] = await query(uid).findMany({ populate: true, orderBy: { id: "asc" } });
        }
        return result;
      };
      const before = await snapshot();
      const routes: [string, string, unknown?][] = [
        ["GET", "/lms/learners?q=lms.student.one"],
        ["GET", `/lms/learners/${one.documentId}/family`],
        ["POST", `/lms/learners/${one.documentId}/guardians`, { email: jane.email, relationship: "PARENT" }],
        ["POST", `/lms/guardian-links/${linkId}/revoke`, {}],
        ["POST", `/lms/learners/${one.documentId}/consents`, { kind: "MEDIA", status: "WITHDRAWN", note: "Must not change" }],
      ];
      for (const [method, path, data] of routes) {
        const response = await runtime.request(path, { method, headers, ...(data === undefined ? {} : { body: JSON.stringify({ data }) }) });
        assert.ok([403, 404, 405].includes(response.status), `${method} ${path}: ${response.status}`);
        assert.deepEqual(await snapshot(), before, `${method} ${path} must not mutate state or append an event`);
      }
    });

    await t.test("the direct legacy history surface still admits its exact permission and retains historical admin evidence", async () => {
      const response = await runtime.request(`/lms/learners/${one.documentId}/history?type=CONSENT_RECORDED`, { headers });
      assert.equal(response.status, 200, await response.clone().text());
      const history = (await response.json() as { data: Awaited<ReturnType<typeof admin.learnerHistory>> }).data;
      assert.ok(history.entries.some(row => (row.payload as Record<string, unknown>).note === "Retained paper evidence"
        && (row.payload as Record<string, unknown>).adminUserId === operator.id));
      const anonymous = await runtime.request(`/lms/learners/${one.documentId}/history`);
      assert.ok([401, 403].includes(anonymous.status));
      await assert.rejects(admin.learnerHistory(strapi, one.documentId, 1, "SOMETHING_ELSE"), { status: 400 });
    });

    await t.test("content-manager opens of a learner profile are recorded; the service's own reads are not", async () => {
      const profile = await query(PROFILE).findOne({ where: { idamboxUser: { documentId: one.documentId } } }) as Row;
      const count = () => query(EVENT).count({ where: { eventType: "LEARNER_RECORD_OPENED", userDocumentId: one.documentId, actorRole: "CentreStaff" } });
      const before = await count();
      await strapi.documents(PROFILE as never).findOne({ documentId: profile.documentId } as never);
      assert.equal(await count(), before, "no admin request, no event");
      const context = (strapi as unknown as { requestContext: { run: <T>(ctx: unknown, fn: () => T) => T } }).requestContext;
      const open = () => context.run({ request: { url: "/content-manager/collection-types/api::lms-learner-profile.lms-learner-profile/x" }, state: { user: { id: operator.id } } },
        () => strapi.documents(PROFILE as never).findOne({ documentId: profile.documentId } as never));
      await open();
      await open();
      assert.equal(await count(), before + 1);
    });

    await t.test("revoking ends the link once", async () => {
      assert.equal(await revokeGuardianLink(strapi, linkId, { actorDocumentId: null, actorRole: "CentreStaff", adminUserId: operator.id }), true);
      assert.equal(await revokeGuardianLink(strapi, linkId, { actorDocumentId: null, actorRole: "CentreStaff", adminUserId: operator.id }), false);
      assert.equal((await query(LINK).findOne({ where: { documentId: linkId } }) as Row).status, "REVOKED");
      for (const type of ["GUARDIAN_LINKED", "GUARDIAN_UNLINKED"]) {
        const history = await admin.learnerHistory(strapi, one.documentId, 1, type);
        assert.ok(history.entries.some(row => row.actorRole === "CentreStaff"
          && (row.payload as Record<string, unknown>).adminUserId === operator.id), type);
      }
    });

    await t.test("retention removes only record-opened events older than 24 months", async () => {
      assert.equal(retention.retentionCutoff(new Date("2026-11-28T00:00:00Z")).toISOString(), "2024-11-28T00:00:00.000Z");
      assert.equal(retention.retentionCutoff(new Date("2026-03-31T10:00:00Z")).toISOString(), "2024-03-31T10:00:00.000Z");
      assert.equal(retention.retentionCutoff(new Date("2028-02-29T10:00:00Z")).toISOString(), "2026-02-28T10:00:00.000Z");
      const now = new Date("2026-11-28T00:00:00Z");
      const at = (iso: string) => new Date(iso);
      await appendLearnerRecordOpened(strapi, { actorDocumentId: jane.documentId, actorRole: "Parent", studentDocumentId: one.documentId, resource: "old", operation: "test" }, at("2024-11-27T23:59:59Z"));
      await appendLearnerRecordOpened(strapi, { actorDocumentId: jane.documentId, actorRole: "Parent", studentDocumentId: one.documentId, resource: "boundary", operation: "test" }, at("2024-11-28T00:00:00Z"));
      const kept = await query(EVENT).count({ where: { eventType: { $ne: "LEARNER_RECORD_OPENED" } } });
      const removed = await retention.purgeExpiredAccessEvents(strapi, now);
      assert.ok(removed >= 1);
      const remaining = await query(EVENT).findMany({ where: { eventType: "LEARNER_RECORD_OPENED", userDocumentId: one.documentId } }) as Row[];
      assert.ok(!remaining.some(row => (row.payload as Record<string, unknown>).resource === "old"));
      assert.ok(remaining.some(row => (row.payload as Record<string, unknown>).resource === "boundary"), "exactly 24 months stays");
      assert.equal(await query(EVENT).count({ where: { eventType: { $ne: "LEARNER_RECORD_OPENED" } } }), kept, "no other event type is touched");
    });
  } finally { await runtime.close(); }
});
