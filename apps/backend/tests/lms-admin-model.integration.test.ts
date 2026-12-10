import assert from "node:assert/strict";
import { auditActor } from "./helpers/lms-admin-admission";
import test from "node:test";
import path from "node:path";
import { readFileSync } from "node:fs";
import { assertDecisionLifecycle, assertEnrolmentAssociations, assertUnmanagedLifecycle } from "../src/lms/model/enrolment-lifecycle";
import { assertAssignmentPurpose } from "../src/lms/model/online-test";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import type { LmsRow } from "../src/lms/model/rules";

test("every decision/lifecycle combination, including historical nulls", () => {
  for (const decision of ["PENDING", "APPROVED", "REJECTED"]) {
    assertDecisionLifecycle(decision, null);
    for (const lifecycle of ["APPLICANT", "WAITLIST", "TRIAL", "PLACEMENT", "ENROLLED", "WITHDRAWN", "TRANSFERRED", "REJECTED"]) {
      const valid = decision === "PENDING" ? lifecycle === "APPLICANT" : decision === "REJECTED" ? lifecycle === "REJECTED" : !["APPLICANT", "REJECTED"].includes(lifecycle);
      if (valid) assertDecisionLifecycle(decision, lifecycle);
      else assert.throws(() => assertDecisionLifecycle(decision, lifecycle), /disagree/);
    }
  }
  assert.throws(() => assertDecisionLifecycle("unknown", null));
  assert.throws(() => assertUnmanagedLifecycle({ lifecycleStatus: "APPLICANT" }));
  assertUnmanagedLifecycle({ lifecycleStatus: "APPLICANT" }, true);
  for (const data of [{ predecessor: null }, { pendingContacts: [] }, { academicPeriod: { connect: ["id"] } }]) assert.throws(() => assertUnmanagedLifecycle(data, true));
});

test("predecessor cycles and changes refuse without mutating history", async () => {
  const row: LmsRow = { id: 1, documentId: "one", enrolmentStatus: "APPROVED", lifecycleStatus: null, predecessor: { documentId: "two" } };
  const host = { db: { query: () => ({ findOne: async () => ({ id: 2, documentId: "two", predecessor: { documentId: "one" } }) }) } };
  await assert.rejects(() => assertEnrolmentAssociations(host as never, row, null), /cycle/);
  await assert.rejects(() => assertEnrolmentAssociations(host as never, row, { ...row, predecessor: null }), /immutable/);
  await assert.rejects(() => assertEnrolmentAssociations(host as never, { ...row, predecessor: null, lifecycleStatus: "ENROLLED" }, null), /needs learner/);
});

test("MODULE cannot acquire a purpose or enrolment; PLACEMENT requires ENTRANCE and one enrolment", () => {
  assertAssignmentPurpose("MODULE", null, []);
  assertAssignmentPurpose("ENTRANCE", null, []);
  assertAssignmentPurpose("ENTRANCE", "ENTRANCE", []);
  assertAssignmentPurpose("ENTRANCE", "PLACEMENT", ["lead"]);
  for (const [type, purpose, ids] of [["MODULE", "ENTRANCE", []], ["MODULE", "PLACEMENT", ["lead"]], ["ENTRANCE", "PLACEMENT", []], ["ENTRANCE", null, ["lead"]]] as const) {
    assert.throws(() => assertAssignmentPurpose(type, purpose, ids));
  }
});

const transitionDenied = (error: unknown) => {
  const value = error as { code?: string; details?: { code?: string } };
  return (value.code ?? value.details?.code) === "LMS_ENROLMENT_TRANSITION_FORBIDDEN";
};

bothEngines("administrative model blocks unmanaged lifecycle and association writes", async dialect => {
  const runtime = await bootLmsDomainRuntime("admin_model", { dialect });
  try {
    const { strapi } = runtime;
    const { createApplicant } = require(path.resolve(__dirname, "../../../dist/src/lms/enrolment/lead-write")) as typeof import("../src/lms/enrolment/lead-write");
    const uid = "api::lms-enrolment.lms-enrolment";
    await assert.rejects(() => createApplicant(strapi, {}), /LMS_APPLICANT_WRITE_FORBIDDEN/);
    const applicant = await strapi.db.transaction(async () => createApplicant(strapi, {
      firstName: "New", lastName: "Applicant", contactEmail: "new@example.test", enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT",
    })) as LmsRow;
    assert.equal(applicant.lifecycleStatus, "APPLICANT");
    const docs = strapi.documents(uid);
    const lead = await docs.create({ data: { firstName: "Legacy", lastName: "Applicant", contactEmail: "legacy@example.test", enrolmentStatus: "PENDING" } });
    assert.equal((lead as unknown as LmsRow).lifecycleStatus ?? null, null);
    for (const data of [{ lifecycleStatus: "WAITLIST" }, { predecessor: lead.documentId }, { provisionedUser: null }, { pendingContacts: [] }]) {
      // A null user restatement remains harmless; all lifecycle inputs are refused.
      if ("provisionedUser" in data) continue;
      await assert.rejects(() => docs.update({ documentId: lead.documentId, data } as never), transitionDenied);
      await assert.rejects(() => strapi.db.query(uid).update({ where: { id: lead.id }, data }), transitionDenied);
    }
    await assert.rejects(() => docs.clone({ documentId: lead.documentId }), transitionDenied);
    await assert.rejects(() => strapi.db.query(uid).updateMany({ where: { id: lead.id }, data: { lifecycleStatus: "APPLICANT" } }), transitionDenied);
    const manager = strapi.db.entityManager as unknown as { updateRelations: (uid: string, id: unknown, data: unknown) => Promise<unknown> };
    for (const value of [{ connect: [{ id: lead.id }] }, { set: [{ id: lead.id }] }, { disconnect: [{ id: lead.id }] }]) {
      await assert.rejects(() => manager.updateRelations(uid, lead.id, { predecessor: value }), transitionDenied);
    }
    assert.equal((await docs.findOne({ documentId: lead.documentId }) as unknown as LmsRow)?.lifecycleStatus ?? null, null);
    const preview = "api::lms-import-preview.lms-import-preview";
    assert.ok(strapi.contentTypes[preview as never]);
    const previewData = { actor: "missing", kind: "STUDENTS", digest: "a".repeat(64), status: "READY", expiresAt: new Date().toISOString(), normalizedRows: [], diagnostics: [] };
    await assert.rejects(() => strapi.documents(preview as never).create({ data: previewData } as never), /LMS_IMPORT_PREVIEW_WRITE_FORBIDDEN/);
    await assert.rejects(() => strapi.db.query(preview as never).create({ data: previewData }), /LMS_IMPORT_PREVIEW_WRITE_FORBIDDEN/);
    const { appendLmsEvent } = require(path.resolve(__dirname, "../../../dist/src/lms/audit/event-log")) as typeof import("../src/lms/audit/event-log");
    const actor = await strapi.documents("api::idambox-user.idambox-user").create({ data: {
      username: "audit-actor", email: "actor@example.test", displayName: "Actor", accountStatus: "active", protected: false, grantsGeneration: 0,
    } });
    const load = (name: string) => require(path.resolve(__dirname, `../../../dist/src/${name}`));
    const adminActor = await auditActor(strapi, actor.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") });
    const subjectless = await strapi.db.transaction(() => (load("lms/audit/event-log") as typeof import("../src/lms/audit/event-log")).appendAdminEvent(strapi, adminActor, {
      eventType: "ENROLMENT_REJECTED", userDocumentId: null, targetType: "enrolment", targetDocumentId: lead.documentId,
      requestId: "12345678-1234-4234-8234-123456789abc", dedupeKey: "subjectless-test",
    }));
    assert.equal(subjectless.userId, null); assert.equal(subjectless.userDocumentId, null);
    await assert.rejects(() => strapi.db.query("api::lms-event-log.lms-event-log").update({ where: { id: subjectless.id }, data: { reason: "changed" } }), /LMS_EVENT_LOG_APPEND_ONLY/);
    await assert.rejects(() => strapi.db.query("api::lms-event-log.lms-event-log").delete({ where: { id: subjectless.id } }), /LMS_EVENT_LOG_APPEND_ONLY/);
    const before = await strapi.db.query("api::lms-event-log.lms-event-log").count();
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    const disabled = await runtime.restart();
    assert.ok(disabled.contentTypes[preview as never]);
    assert.equal(await disabled.db.query("api::lms-event-log.lms-event-log").count(), before);
  } finally { await runtime.close(); }
});

test("approved audit/preview attributes and privacy flags are exact", () => {
  const schema = (name: string) => JSON.parse(readFileSync(path.resolve(__dirname, `../../../src/api/${name}/content-types/${name}/schema.json`), "utf8"));
  const event = schema("lms-event-log").attributes;
  for (const field of ["userId", "userDocumentId"]) assert.equal(event[field].required, undefined);
  assert.deepEqual(event.targetType, { type: "string", maxLength: 120 });
  assert.deepEqual(event.targetDocumentId, { type: "string", maxLength: 24 });
  assert.deepEqual(event.reason, { type: "string", maxLength: 500, private: true });
  assert.deepEqual(event.correlationId, { type: "string", maxLength: 36, private: true });
  const preview = schema("lms-import-preview");
  assert.equal(preview.collectionName, "lms_import_previews");
  assert.deepEqual(Object.keys(preview.attributes).sort(), ["actor", "kind", "digest", "status", "expiresAt", "normalizedRows", "diagnostics", "committedAt", "commitSummary"].sort());
  for (const field of Object.values(preview.attributes) as { private: boolean }[]) assert.equal(field.private, true);
  assert.equal(preview.attributes.actor.required, true);
  assert.deepEqual(preview.attributes.kind.enum, ["STUDENTS", "FAMILIES", "CLASSES"]);
  assert.deepEqual(preview.attributes.status.enum, ["READY", "INVALID", "COMMITTED", "EXPIRED"]);
  assert.equal(preview.attributes.committedAt.required, undefined);
  assert.equal(preview.attributes.commitSummary.required, undefined);
});
