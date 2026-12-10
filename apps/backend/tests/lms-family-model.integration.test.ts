import test from "node:test";
import { registerFamilyDatabaseGuard } from "../src/lms/model/family";
import assert from "node:assert/strict";
import path from "node:path";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

/* docs/contract-gaps/lms-phase-20-families-consent.md items 1 to 3: guardian link, consent and family enrolment invariants. */
const SUBJECT = "api::lms-subject.lms-subject";
const CAMPUS = "api::lms-campus.lms-campus";
const LINK = "api::lms-guardian-link.lms-guardian-link";
const CONSENT = "api::lms-learner-consent.lms-learner-consent";
const FAMILY = "api::lms-family-enrolment.lms-family-enrolment";
const ENROLMENT = "api::lms-enrolment.lms-enrolment";
const USER = "api::idambox-user.idambox-user";

type Row = { documentId: string; [attribute: string]: unknown };
type Documents = {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row | null>;
  delete: (input: { documentId: string }) => Promise<unknown>;
};
const hasCode = (code: string) => (error: unknown) => {
  assert.ok(error instanceof Error);
  assert.match(error.message, new RegExp(`^${code}:`));
  return true;
};

for (const enabled of ["true", "false"]) {
  bothEngines(`family model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_family", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    try {
      const strapi = booted.strapi;
      const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
      const user = (name: string) => docs(USER).create({ data: { username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false } });
      const [parent, child, sibling, other] = [await user("fm-parent"), await user("fm-child"), await user("fm-sibling"), await user("fm-other")];
      const campus = await docs(CAMPUS).create({ data: { name: "North", code: "NTH" } });
      const southCampus = await docs(CAMPUS).create({ data: { name: "South", code: "STH" } });
      const subject = await docs(SUBJECT).create({ data: { name: "Maths" } });
      const now = new Date().toISOString();
      // The runtime's own module instance holds the capability (the compiled test copy is a different module).
      const { withTrustedFamilyWrite } = require(path.join(strapi.dirs.dist.root, "src/lms/model/family.js")) as typeof import("../src/lms/model/family");
      const trustedFor = <T>(student: Row, write: () => Promise<T>) => withTrustedFamilyWrite(strapi, student.documentId, write);
      const link = (data: Record<string, unknown> = {}) => trustedFor(child, () => docs(LINK).create({ data: {
        guardian: parent.documentId, student: child.documentId, relationship: "PARENT", source: "CENTRE", linkedAt: now, ...data } }));

      await t.test("the three types are registered whatever IDAMBOX_APP_LMS_ENABLED says", () => {
        for (const [uid, table] of [[LINK, "lms_guardian_links"], [CONSENT, "lms_learner_consents"], [FAMILY, "lms_family_enrolments"]] as const) {
          assert.equal(strapi.db.metadata.get(uid as never).tableName, table);
        }
      });

      let active: Row;
      await t.test("a guardian link is written only through the family actions", async () => {
        await assert.rejects(docs(LINK).create({ data: { guardian: parent.documentId, student: child.documentId, relationship: "PARENT", source: "CENTRE", linkedAt: now } }),
          hasCode("LMS_FAMILY_ACTION_REQUIRED"));
        active = await link();
        assert.equal(active.status, "ACTIVE");
        await assert.rejects(docs(LINK).update({ documentId: active.documentId, data: { relationship: "CARER" } }), hasCode("LMS_FAMILY_ACTION_REQUIRED"));
        await assert.rejects(docs(LINK).delete({ documentId: active.documentId }), hasCode("LMS_FAMILY_ACTION_REQUIRED"));
      });

      await t.test("database, bulk and relation-only writes cannot bypass family actions", async () => {
        const deny = hasCode("LMS_FAMILY_ACTION_REQUIRED");
        await assert.rejects(strapi.db.query(LINK as never).create({ data: { guardian: parent.id, student: child.id, relationship: "PARENT", source: "CENTRE", linkedAt: now, status: "ACTIVE" } }), deny);
        await assert.rejects(strapi.db.query(LINK as never).update({ where: { documentId: active.documentId }, data: { relationship: "CARER" } }), deny);
        await assert.rejects(strapi.db.query(LINK as never).delete({ where: { documentId: active.documentId } }), deny);
        await assert.rejects(strapi.db.query(CONSENT as never).create({ data: { student: child.id, kind: "MEDIA", status: "GIVEN", recordedVia: "CENTRE", recordedAt: now } }), deny);
        const manager = strapi.db.entityManager as any;
        for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
          await assert.rejects(manager[method](LINK, active.id, { guardian: { set: [{ id: other.id }] } }), deny);
          await assert.rejects(manager[method](CONSENT, 1, { student: { set: [{ id: sibling.id }] } }), deny);
        }
        await assert.rejects(strapi.db.query(LINK as never).updateMany({ where: { documentId: active.documentId }, data: { status: "REVOKED", revokedAt: now } }), /LMS_(?:FAMILY_ACTION_REQUIRED|BULK_WRITE_FORBIDDEN)/);

      });

      await t.test("guardian link invariants", async () => {
        await assert.rejects(link(), hasCode("LMS_DUPLICATE_KEY"));
        await assert.rejects(trustedFor(child, () => docs(LINK).create({ data: { guardian: child.documentId, student: child.documentId, relationship: "PARENT", source: "CENTRE", linkedAt: now } })),
          hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(link({ status: "REVOKED" }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(link({ guardian: other.documentId, linkedAt: "not a time" }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(trustedFor(child, () => docs(LINK).update({ documentId: active.documentId, data: { student: sibling.documentId } })), (error: unknown) => {
          assert.ok(error instanceof Error); assert.match(error.message, /^LMS_(?:IMMUTABLE_IDENTITY|FAMILY_ACTION_REQUIRED):/); return true;
        });
        // A trusted write for one Student does not admit a write for another.
        await assert.rejects(trustedFor(sibling, () => docs(LINK).create({ data: { guardian: parent.documentId, student: child.documentId, relationship: "PARENT", source: "CENTRE", linkedAt: now } })),
          hasCode("LMS_FAMILY_ACTION_REQUIRED"));
        const siblingLink = await trustedFor(sibling, () => docs(LINK).create({ data: { guardian: parent.documentId, student: sibling.documentId, relationship: "GUARDIAN", source: "ENROLMENT", linkedAt: now } }));
        assert.equal(siblingLink.relationship, "GUARDIAN");
      });

      await t.test("a revoked link stays revoked and a new link can follow", async () => {
        const revoked = await trustedFor(child, () => docs(LINK).update({ documentId: active.documentId, data: { status: "REVOKED", revokedAt: now } }));
        assert.equal(revoked?.status, "REVOKED");
        await assert.rejects(trustedFor(child, () => docs(LINK).update({ documentId: active.documentId, data: { status: "ACTIVE", revokedAt: null } })), hasCode("LMS_FIELD_INVALID"));
        const again = await link();
        assert.notEqual(again.documentId, active.documentId);
      });

      await t.test("one consent per Student and kind, written only through the family actions", async () => {
        const consent = (data: Record<string, unknown> = {}) => trustedFor(child, () => docs(CONSENT).create({ data: {
          student: child.documentId, kind: "AI_MARKING", status: "GIVEN", recordedVia: "PARENT", recordedBy: parent.documentId, recordedAt: now, ...data } }));
        await assert.rejects(docs(CONSENT).create({ data: { student: child.documentId, kind: "AI_MARKING", status: "GIVEN", recordedVia: "PARENT", recordedAt: now } }),
          hasCode("LMS_FAMILY_ACTION_REQUIRED"));
        const given = await consent();
        await assert.rejects(strapi.db.query(CONSENT as never).update({ where: { documentId: given.documentId }, data: { status: "WITHDRAWN" } }), hasCode("LMS_FAMILY_ACTION_REQUIRED"));
        await assert.rejects(strapi.db.query(CONSENT as never).delete({ where: { documentId: given.documentId } }), hasCode("LMS_FAMILY_ACTION_REQUIRED"));
        for (const data of [{ student: { set: [sibling.documentId] } }, { recordedBy: { disconnect: [parent.documentId] } }]) {
          await assert.rejects(docs(CONSENT).update({ documentId: given.documentId, data }), hasCode("LMS_FAMILY_ACTION_REQUIRED"));
        }
        await assert.rejects(consent({ status: "WITHDRAWN" }), hasCode("LMS_DUPLICATE_KEY"));
        await assert.rejects(consent({ kind: "UNKNOWN" }), (error: unknown) => error instanceof Error);
        await consent({ kind: "MEDIA" });
        await assert.rejects(docs(CONSENT).update({ documentId: given.documentId, data: { status: "WITHDRAWN" } }), hasCode("LMS_FAMILY_ACTION_REQUIRED"));
        const withdrawn = await trustedFor(child, () => docs(CONSENT).update({ documentId: given.documentId, data: { status: "WITHDRAWN", recordedAt: now } }));
        assert.equal(withdrawn?.status, "WITHDRAWN");
        await assert.rejects(trustedFor(child, () => docs(CONSENT).update({ documentId: given.documentId, data: { kind: "MEDIA" } })), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(trustedFor(child, () => docs(CONSENT).delete({ documentId: given.documentId })), hasCode("LMS_FAMILY_ACTION_REQUIRED"));
      });

      await t.test("family enrolments and the optional enrolment fields", async () => {
        const family = await docs(FAMILY).create({ data: { guardianFirstName: "Ana", guardianLastName: "Ngata", guardianEmail: "ana@family.test",
          relationship: "PARENT", campus: campus.documentId, privacyNoticeVersion: "2026-11-28", submittedAt: now } });
        await assert.rejects(docs(FAMILY).create({ data: { guardianFirstName: "A", guardianLastName: "B", guardianEmail: "b@family.test", relationship: "PARENT",
          privacyNoticeVersion: "2026-11-28", submittedAt: now } }), hasCode("LMS_REQUIRED_RELATION"));
        const lead = (data: Record<string, unknown>) => docs(ENROLMENT).create({ data: { firstName: "Pip", lastName: "Ngata", contactEmail: "ana@family.test",
          campus: campus.documentId, familyEnrolment: family.documentId, ...data } });
        const pip = await lead({ dateOfBirth: "2019-03-04", yearLevel: "Y1", daySchool: "North Primary", subjects: [subject.documentId],
          requestedConsents: { AI_MARKING: true, MEDIA: false, COMMUNICATION: true }, childHasOwnEmail: false });
        assert.equal(pip.yearLevel, "Y1");
        await assert.rejects(lead({ dateOfBirth: "2999-01-01" }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(lead({ yearLevel: "PREP" }), (error: unknown) => error instanceof Error);
        await assert.rejects(lead({ campus: southCampus.documentId }), hasCode("LMS_FIELD_INVALID"));
        await assert.rejects(lead({ subjects: ["aaaaaaaaaaaaaaaaaaaaaaaa"] }), hasCode("LMS_REQUIRED_RELATION"));
        // A single-learner enrolment without any family field is unchanged.
        await docs(ENROLMENT).create({ data: { firstName: "Solo", lastName: "Learner", contactEmail: "solo@family.test", campus: campus.documentId } });
        await assert.rejects(docs(FAMILY).delete({ documentId: family.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(CAMPUS).delete({ documentId: campus.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
        await assert.rejects(docs(FAMILY).update({ documentId: family.documentId, data: { campus: southCampus.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
      });
    } finally {
      await booted.close();
    }
  });
}

test("family relation guard skips unregistered models and caches metadata; inverse nested edits refuse", async () => {
  let reads = 0, hasChecks = 0, calls = 0;
  const manager: any = Object.fromEntries(["attachRelations", "updateRelations", "deleteRelations"].map(method => [method, async () => { calls++; }]));
  const host: any = { db: { entityManager: manager, lifecycles: { subscribe: () => {} }, metadata: {
    has: (uid: string) => { hasChecks++; return uid === "test::inverse"; },
    get: () => { reads++; return { attributes: { links: { type: "relation", target: LINK } } }; },
  } } };
  registerFamilyDatabaseGuard(host, error => error);
  for (let index = 0; index < 3; index++) await manager.updateRelations("plugin::upload.file", 1, { unrelated: [] });
  assert.equal(reads, 0); assert.equal(hasChecks, 1); assert.equal(calls, 3);
  for (const value of [{ connect: ["a".repeat(24)] }, { disconnect: ["a".repeat(24)] }, { set: [] }, null]) {
    await assert.rejects(manager.updateRelations("test::inverse", 1, { links: value }), { code: "LMS_FAMILY_ACTION_REQUIRED" });
  }
  await assert.rejects(manager.deleteRelations("test::inverse", 1), { code: "LMS_FAMILY_ACTION_REQUIRED" });
  assert.equal(reads, 1); assert.equal(hasChecks, 2);
});
