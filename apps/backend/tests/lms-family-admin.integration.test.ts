import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 11 and 12: centre staff family actions in Strapi admin, the
 * content-manager read hook, the learner history and the 24-month retention of record-opened events.
 */
const USER = "api::idambox-user.idambox-user";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
const EVENT = "api::lms-event-log.lms-event-log";
const LINK = "api::lms-guardian-link.lms-guardian-link";
type Row = { id: number; documentId: string; [key: string]: unknown };

test("centre staff link, revoke and record paper consents; history and retention follow the policy", { timeout: 600_000 }, async t => {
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

    await t.test("search finds learners with a profile by name or email", async () => {
      assert.ok((await admin.searchLearners(strapi, "lms.student.one")).some(row => row?.documentId === one.documentId));
      assert.deepEqual(await admin.searchLearners(strapi, "x"), []);
    });

    let linkId = "";
    await t.test("linking by email assigns Parent and leaves an event naming the admin", async () => {
      const family = await admin.linkByEmail(strapi, operator.id, one.documentId, { email: "Jane.Doe@idambox.com", relationship: "GUARDIAN" });
      // The development seed's Parent One is linked to Student One as well; this case is about Jane's link.
      const janes = family.guardians.filter(row => row.guardian?.documentId === jane.documentId);
      assert.deepEqual(janes.map(row => [row.status, row.source, row.relationship]), [["ACTIVE", "CENTRE", "GUARDIAN"]]);
      linkId = janes[0].documentId;
      const roles = (await query(USER).findOne({ where: { documentId: jane.documentId }, populate: { roles: true } }) as Row).roles as Row[];
      assert.ok(roles.some(role => role.name === "Parent"));
      const events = await query(EVENT).findMany({ where: { eventType: "GUARDIAN_LINKED", userDocumentId: one.documentId } }) as Row[];
      const event = events.find(row => (row.payload as Record<string, unknown>).guardianDocumentId === jane.documentId)!;
      assert.equal((event.payload as Record<string, unknown>).adminUserId, operator.id);
      await assert.rejects(admin.linkByEmail(strapi, operator.id, one.documentId, { email: "nobody@example.test", relationship: "PARENT" }), { status: 404 });
      await assert.rejects(admin.linkByEmail(strapi, operator.id, one.documentId, { email: "lms.student.one@idambox.com", relationship: "PARENT" }), { status: 400 });
      await assert.rejects(admin.linkByEmail(strapi, operator.id, one.documentId, { email: "jane.doe@idambox.com", relationship: "AUNT" }), { status: 400 });
    });

    await t.test("a paper consent needs its note and is kept in the history", async () => {
      await assert.rejects(admin.paperConsent(strapi, operator.id, one.documentId, { kind: "MEDIA", status: "GIVEN" }), { status: 400 });
      const family = await admin.paperConsent(strapi, operator.id, one.documentId, { kind: "MEDIA", status: "GIVEN", note: "Enrolment form, 3 December" });
      assert.equal(family.consents.find(row => row.kind === "MEDIA")?.status, "GIVEN");
      const history = await admin.learnerHistory(strapi, one.documentId, 1, "CONSENT_RECORDED");
      assert.ok(history.entries.some(row => (row.payload as Record<string, unknown>).note === "Enrolment form, 3 December"));
      await assert.rejects(admin.learnerHistory(strapi, one.documentId, 1, "SOMETHING_ELSE"), { status: 400 });
    });

    await t.test("content-manager opens of a learner profile are recorded; the service's own reads are not", async () => {
      const profile = await query(PROFILE).findOne({ where: { idamboxUser: { documentId: one.documentId } } }) as Row;
      const count = () => query(EVENT).count({ where: { eventType: "LEARNER_RECORD_OPENED", userDocumentId: one.documentId, actorRole: "CentreStaff" } });
      const before = await count();
      await strapi.documents(PROFILE as never).findOne({ documentId: profile.documentId } as never);
      assert.equal(await count(), before, "no admin request, no event");
      const context = (strapi as unknown as { requestContext: { run: <T>(ctx: unknown, fn: () => T) => T } }).requestContext;
      await context.run({ request: { url: "/content-manager/collection-types/api::lms-learner-profile.lms-learner-profile/x" }, state: { user: { id: operator.id } } },
        () => strapi.documents(PROFILE as never).findOne({ documentId: profile.documentId } as never));
      assert.equal(await count(), before + 1);
    });

    await t.test("revoking ends the link once", async () => {
      await admin.learnerFamily(strapi, one.documentId);
      const { revokeGuardianLink } = require(`${strapi.dirs.dist.root}/src/lms/family/links.js`) as typeof import("../src/lms/family/links");
      assert.equal(await revokeGuardianLink(strapi, linkId, { actorDocumentId: null, actorRole: "CentreStaff", adminUserId: operator.id }), true);
      assert.equal(await revokeGuardianLink(strapi, linkId, { actorDocumentId: null, actorRole: "CentreStaff", adminUserId: operator.id }), false);
      assert.equal((await query(LINK).findOne({ where: { documentId: linkId } }) as Row).status, "REVOKED");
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
