import assert from "node:assert/strict";
import test from "node:test";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import type { EnrolmentProvisioner } from "../src/lms/enrolment/approve";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 4 and 5: the public family form and the approval that
 * provisions or reuses the guardian, assigns the Parent Role, links and stores the child's consents.
 */
const LEAD = "api::lms-enrolment.lms-enrolment";
const FAMILY = "api::lms-family-enrolment.lms-family-enrolment";
const USER = "api::idambox-user.idambox-user";
const LINK = "api::lms-guardian-link.lms-guardian-link";
const CONSENT = "api::lms-learner-consent.lms-learner-consent";
type Row = { id: number; documentId: string; [key: string]: unknown };

test("one family form enrols several children, and approval links the guardian as Parent", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_family_enrolment");
  const { strapi } = runtime;
  try {
    const approval = () => require(`${strapi.dirs.dist.root}/src/lms/enrolment/approve.js`) as typeof import("../src/lms/enrolment/approve");
    const query = (uid: string) => strapi.db.query(uid as never);
    const campus = await strapi.documents("api::lms-campus.lms-campus").create({ data: { name: "Family Campus", code: "FAMILY" } });
    const subject = await query("api::lms-subject.lms-subject").findOne({ where: { name: "English" } }) as Row;
    // The shared public-form limiter allows five posts per address per 15 minutes; this test posts more, so each send
    // starts from empty buckets (the limiter itself is covered by the public endpoint tests).
    const buckets = strapi.db.metadata.get("api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket" as never).tableName;
    const send = async (data: unknown) => {
      await strapi.db.connection(buckets).delete();
      return runtime.request("/api/v1/lms/family_enrolments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data }) });
    };
    const child = (firstName: string, extra: Record<string, unknown> = {}) => ({ firstName, lastName: "Ngata", dateOfBirth: "2019-03-04", yearLevel: "Y1",
      daySchool: "North Primary", subjects: [subject.documentId], consents: { AI_MARKING: true, MEDIA: false, COMMUNICATION: true }, ...extra });
    const family = (children: unknown[], guardian: Record<string, unknown> = {}) => ({ guardian: { firstName: "Ana", lastName: "Ngata", email: "Ana.Ngata@Family.test",
      phone: "0400 000 000", relationship: "PARENT", ...guardian }, campus: campus.documentId, privacyNoticeVersion: "2026-11-28", children });
    const leads = async () => await query(LEAD).findMany({ where: { campus: { documentId: campus.documentId } }, populate: { familyEnrolment: true, subjects: true } }) as Row[];

    await t.test("two children with one parent email become two pending enrolments of one family", async () => {
      const response = await send(family([child("Pip", { yearLevel: "Y2" }), child("Ari", { dateOfBirth: "2016-07-08", yearLevel: "Y4", email: "ari@family.test" })]));
      assert.equal(response.status, 200, await response.clone().text());
      assert.deepEqual(await response.json(), { accepted: true });
      const rows = await leads();
      assert.deepEqual(rows.map(row => row.firstName).sort(), ["Ari", "Pip"]);
      assert.ok(rows.every(row => row.enrolmentStatus === "PENDING" && (row.familyEnrolment as Row).documentId === (rows[0].familyEnrolment as Row).documentId));
      const pip = rows.find(row => row.firstName === "Pip")!;
      assert.equal(pip.contactEmail, "ana.ngata@family.test");
      assert.equal(pip.childHasOwnEmail, false);
      assert.deepEqual(pip.requestedConsents, { AI_MARKING: true, MEDIA: false, COMMUNICATION: true });
      assert.deepEqual((pip.subjects as Row[]).map(row => row.documentId), [subject.documentId]);
      assert.equal(await query(FAMILY).count({ where: { campus: { documentId: campus.documentId } } }), 1);
    });

    await t.test("an exact repeat adds nothing and still answers the same", async () => {
      const response = await send(family([child("Pip", { yearLevel: "Y2" })]));
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { accepted: true });
      assert.equal((await leads()).length, 2);
      assert.equal(await query(FAMILY).count({ where: { campus: { documentId: campus.documentId } } }), 1);
    });

    await t.test("invalid families are refused without writing", async () => {
      const before = (await leads()).length;
      for (const body of [
        family([]), family(Array.from({ length: 7 }, (_, index) => child(`Kid${index}`))),
        family([child("Old", { dateOfBirth: "1990-01-01" })]), family([child("Future", { dateOfBirth: "2999-01-01" })]),
        family([child("Ghost", { subjects: ["z".repeat(24)] })]), family([child("Prep", { yearLevel: "PREP" })]),
        { ...family([child("Bad")]), campus: "z".repeat(24) }, family([child("NoConsents", { consents: undefined })]),
      ].entries()) assert.equal((await send(body[1])).status, 400, `case ${body[0]}`);
      assert.equal((await leads()).length, before);
    });

    const admin = await query("admin::user").create({ data: { firstname: "Family", lastname: "Approver", email: "family-approver@example.test", isActive: true } }) as { id: number };
    const provision: EnrolmentProvisioner = async (host, locked) => host.documents(USER as never).create({ data: {
      username: locked.contactEmail, email: locked.contactEmail, displayName: `${locked.firstName} ${locked.lastName}`, accountStatus: "active", protected: false, grantsGeneration: 0,
    } } as never) as unknown as { documentId: string };
    const restore = approval().setEnrolmentProvisionerForTests(strapi, provision);
    try {
      await t.test("a child without an email of their own is not approved onto the parent's email", async () => {
        const pip = (await leads()).find(row => row.firstName === "Pip")!;
        await assert.rejects(approval().approveEnrolment(strapi, admin.id, { params: { enrolmentId: pip.documentId }, body: { data: {} } }),
          (error: Error & { code?: string }) => error.code === "LMS_ENROLMENT_SIGN_IN_REQUIRED");
        assert.equal((await query(LEAD).findOne({ where: { documentId: pip.documentId } }) as Row).enrolmentStatus, "PENDING");
      });

      await t.test("approval provisions the guardian once, assigns Parent, links and stores the ticked consents", async () => {
        const ari = (await leads()).find(row => row.firstName === "Ari")!;
        const result = await approval().approveEnrolment(strapi, admin.id, { params: { enrolmentId: ari.documentId }, body: { data: {} } }) as { data: { provisionedUser: { documentId: string } } };
        const learner = result.data.provisionedUser.documentId;
        const guardian = await query(USER).findOne({ where: { email: "ana.ngata@family.test" }, populate: { roles: true } }) as Row;
        assert.ok(guardian);
        assert.deepEqual((guardian.roles as Row[]).map(role => role.name), ["Parent"]);
        const links = await query(LINK).findMany({ where: { guardian: { documentId: guardian.documentId } }, populate: { student: true } }) as Row[];
        assert.deepEqual(links.map(row => [(row.student as Row).documentId, row.status, row.source, row.relationship]), [[learner, "ACTIVE", "ENROLMENT", "PARENT"]]);
        const consents = await query(CONSENT).findMany({ where: { student: { documentId: learner } } }) as Row[];
        assert.deepEqual(consents.map(row => [row.kind, row.status, row.recordedVia]).sort(), [["AI_MARKING", "GIVEN", "ENROLMENT"], ["COMMUNICATION", "GIVEN", "ENROLMENT"]]);
        // A replay changes nothing.
        await approval().approveEnrolment(strapi, admin.id, { params: { enrolmentId: ari.documentId }, body: { data: {} } });
        assert.equal(await query(LINK).count({ where: { guardian: { documentId: guardian.documentId } } }), 1);
        assert.equal(await query(USER).count({ where: { email: "ana.ngata@family.test" } }), 1);
      });

      await t.test("an existing person is reused as guardian and keeps their other Roles", async () => {
        const jane = await query(USER).findOne({ where: { email: "jane.doe@idambox.com" }, populate: { roles: true } }) as Row;
        const before = (jane.roles as Row[]).map(role => role.documentId).sort();
        assert.equal((await send(family([child("Mia", { email: "mia@family.test", dateOfBirth: "2015-01-02" })], { email: "jane.doe@idambox.com", firstName: "Jane", lastName: "Doe" }))).status, 200);
        const mia = (await leads()).find(row => row.firstName === "Mia")!;
        const result = await approval().approveEnrolment(strapi, admin.id, { params: { enrolmentId: mia.documentId }, body: { data: {} } }) as { data: { provisionedUser: { documentId: string } } };
        const after = await query(USER).findOne({ where: { documentId: jane.documentId }, populate: { roles: true } }) as Row;
        const roles = (after.roles as Row[]);
        assert.ok(before.every(id => roles.some(role => role.documentId === id)), "existing Roles kept");
        assert.ok(roles.some(role => role.name === "Parent"));
        assert.ok(await query(LINK).findOne({ where: { guardian: { documentId: jane.documentId }, student: { documentId: result.data.provisionedUser.documentId }, status: "ACTIVE" } }));
      });
    } finally { restore(); }
  } finally { await runtime.close(); }
});
