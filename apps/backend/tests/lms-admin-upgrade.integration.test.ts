import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { enrolmentBackfillOutcome } from "../src/lms/enrolment/backfill";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { createDisposableDatabase, bootDisposableStrapi } from "./helpers/lms-disposable-database";
import { createReleaseRuntime, databaseForRuntime } from "./helpers/lms-platform-migration-runtime";
import type { LmsRow } from "../src/lms/model/rules";

const backend = path.resolve(__dirname, "../../..");
const LEAD = "api::lms-enrolment.lms-enrolment";
const EVENT = "api::lms-event-log.lms-event-log";
const PRE_PHASE_21_MODEL = "dfd3d9eaa";
const newLeadFields = ["lifecycleStatus", "lmsClass", "academicPeriod", "subjectLevel", "predecessor", "lifecycleChangedAt", "waitlistedAt", "closedAt", "decisionReason", "trialSession", "trialOutcome", "placementAssignment", "pendingContacts"];

test("dry-run evidence rules refuse to infer historical placement from approval or current membership", () => {
  assert.equal(enrolmentBackfillOutcome({ enrolmentStatus: "PENDING", lifecycleStatus: null, provisionedUser: null }), "APPLICANT");
  assert.equal(enrolmentBackfillOutcome({ enrolmentStatus: "REJECTED", lifecycleStatus: null, provisionedUser: null }), "REJECTED");
  assert.equal(enrolmentBackfillOutcome({ enrolmentStatus: "APPROVED", lifecycleStatus: null, provisionedUser: { documentId: "person" } }), "REVIEW");
  assert.equal(enrolmentBackfillOutcome({ enrolmentStatus: "APPROVED", lifecycleStatus: null, provisionedUser: { documentId: "person" } }, true), "ENROLLED");
  for (const lifecycleStatus of ["WITHDRAWN", "TRANSFERRED", "ENROLLED"]) assert.equal(enrolmentBackfillOutcome({ enrolmentStatus: "APPROVED", lifecycleStatus, provisionedUser: {} }), "UNCHANGED");
});

async function snapshot(host: Core.Strapi) {
  const uids = ["api::idambox-user.idambox-user", "api::role.role", "api::function.function", "api::function-api.function-api", "api::lms-learner-profile.lms-learner-profile", "api::lms-class.lms-class", "api::lms-family-enrolment.lms-family-enrolment", "api::lms-guardian-link.lms-guardian-link", "api::lms-learner-consent.lms-learner-consent", LEAD, EVENT];
  return Object.fromEntries(await Promise.all(uids.map(async uid => {
    const rows = await host.db.query(uid as never).findMany({ populate: true, orderBy: { id: "asc" } }) as LmsRow[];
    const clean = (input: unknown): unknown => {
      if (Array.isArray(input)) return input.map(clean);
      if (!input || typeof input !== "object" || input instanceof Date) return input;
      const value = input as Record<string, unknown>;
      const omit = "enrolmentStatus" in value ? newLeadFields : "eventType" in value ? ["targetType", "targetDocumentId", "reason", "correlationId"] : [];
      return Object.fromEntries(Object.entries(value).filter(([key]) => !omit.includes(key)).map(([key, child]) => [key, clean(child)]));
    };
    const normalized = rows.map(clean);
    return [uid, JSON.parse(JSON.stringify(normalized))];
  })));
}

bothEngines("pre-21 populated schema upgrades without changing identities, grants, membership or history", async dialect => {
  const database = await createDisposableDatabase(backend, "admin_upgrade", dialect === "postgres" ? process.env : {});
  const release = await createReleaseRuntime(backend, PRE_PHASE_21_MODEL, "admin-pre-model");
  const target = databaseForRuntime(database, backend, release.appDir);
  let old: Awaited<ReturnType<typeof bootDisposableStrapi<Core.Strapi>>> | undefined;
  let upgraded: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  try {
    old = await bootDisposableStrapi<Core.Strapi>(release.appDir, "admin_upgrade", {
      ENV_PATH: path.join(release.appDir, ".missing-env"), NODE_ENV: "test", IDAMBOX_APP_LMS_ENABLED: "true", IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_LMS: "true",
    }, { database: target });
    const host = old.strapi;
    assert.equal("lifecycleStatus" in host.contentTypes[LEAD].attributes, false, "must really boot the pre-21 model");
    assert.equal("api::lms-import-preview.lms-import-preview" in host.contentTypes, false);
    const docs = (uid: string, data: Record<string, unknown>) => host.documents(uid as never).create({ data } as never) as unknown as Promise<LmsRow>;
    const campus = await docs("api::lms-campus.lms-campus", { name: "Upgrade campus", code: "UPGRADE" });
    const family = await docs("api::lms-family-enrolment.lms-family-enrolment", { guardianFirstName: "Family", guardianLastName: "Keeper", guardianEmail: "keeper@example.test", relationship: "PARENT", campus: campus.documentId, privacyNoticeVersion: "2026-01", submittedAt: new Date().toISOString() });
    const learners = await host.db.query("api::idambox-user.idambox-user").findMany({ where: { email: { $in: ["lms.student.one@idambox.com", "lms.student.two@idambox.com"] } }, orderBy: { email: "asc" } });
    const classes = await host.db.query("api::lms-class.lms-class").findMany({ orderBy: { className: "asc" } });
    assert.equal(learners.length, 2); assert.equal(classes.length, 2);
    const admin = await host.db.query("admin::user").create({ data: { firstname: "Upgrade", lastname: "Administrator", email: "upgrade-admin@example.test", isActive: true } });
    for (const group of classes) await seedMemberships(host, () => host.documents("api::lms-class.lms-class").update({ documentId: group.documentId, data: { campus: campus.documentId } } as never));
    await seedMemberships(host, () => host.documents("api::lms-class.lms-class").update({ documentId: classes[1].documentId, data: { students: { connect: [learners[0].documentId] } } } as never));
    const pending = await docs(LEAD, { firstName: "Pending", lastName: "Family", contactEmail: "pending@example.test", campus: campus.documentId, enrolmentStatus: "PENDING", familyEnrolment: family.documentId, childHasOwnEmail: true });
    const rejected = await docs(LEAD, { firstName: "Rejected", lastName: "Legacy", contactEmail: "rejected@example.test", enrolmentStatus: "PENDING" });
    const approved: LmsRow[] = [];
    const meta = host.db.metadata.get(LEAD);
    const status = (meta.attributes.enrolmentStatus as { columnName: string }).columnName;
    for (const learner of learners) {
      const profile = await host.db.query("api::lms-learner-profile.lms-learner-profile").findOne({ where: { idamboxUser: { documentId: learner.documentId } } });
      if (profile) await host.documents("api::lms-learner-profile.lms-learner-profile").update({ documentId: profile.documentId, data: { enrolmentSource: "ENROL" } });
      else await docs("api::lms-learner-profile.lms-learner-profile", { idamboxUser: learner.documentId, enrolmentSource: "ENROL" });
      const lead = await docs(LEAD, { firstName: "Approved", lastName: String(learner.displayName), contactEmail: learner.email, campus: campus.documentId, enrolmentStatus: "PENDING" });
      // Synthetic pre-release data below write guards, never a replacement provisioning or approval path.
      await host.db.connection(meta.tableName).where({ id: lead.id }).update({ [status]: "APPROVED" });
      const relation = meta.attributes.provisionedUser as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } };
      await host.db.connection(relation.joinTable.name).insert({ [relation.joinTable.joinColumn.name]: lead.id, [relation.joinTable.inverseJoinColumn.name]: learner.id });
      const { appendLmsEvent } = require(release.dist("lms/audit/event-log")) as typeof import("../src/lms/audit/event-log");
      await appendLmsEvent(host, { eventType: "APPROVED", occurredAt: new Date(), userDocumentId: learner.documentId, actorRole: "Admin", sourceType: "enrolment", sourceId: lead.id, sourceDocumentId: lead.documentId, dedupeKey: `enrolment:${lead.documentId}:APPROVED`, payload: { adminId: admin.id } });
      approved.push(lead);
    }
    await host.db.connection(meta.tableName).where({ id: rejected.id }).update({ [status]: "REJECTED" });
    const guardian = await host.db.query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.tutor@idambox.com" } });
    assert.ok(guardian);
    const links = require(release.dist("lms/family/links")) as typeof import("../src/lms/family/links");
    await links.assignParentRole(host, guardian.documentId);
    await links.linkGuardian(host, { guardian: guardian.documentId, student: learners[0].documentId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Admin", adminUserId: admin.id });
    // Exercise a populated physical NOT NULL legacy shape as well as the actual committed old content model.
    // SQLite must rebuild this table to relax the pair; production source/schema files are never overlaid.
    const oldEvent = host.db.metadata.get(EVENT);
    const subjectIdColumn = (oldEvent.attributes.userId as {columnName: string}).columnName;
    const subjectDocumentColumn = (oldEvent.attributes.userDocumentId as {columnName: string}).columnName;
    if (dialect === "sqlite") await host.db.connection.raw("PRAGMA foreign_keys = OFF");
    try {
      await host.db.getSchemaConnection().alterTable(oldEvent.tableName, table => {
        table.integer(subjectIdColumn).notNullable().alter();
        table.string(subjectDocumentColumn, 255).notNullable().alter();
      });
    } finally { if (dialect === "sqlite") await host.db.connection.raw("PRAGMA foreign_keys = ON"); }
    for (const column of [subjectIdColumn, subjectDocumentColumn]) assert.equal((await host.db.getConnection(oldEvent.tableName).columnInfo(column)).nullable, false);
    if (dialect === "sqlite") assert.deepEqual(await host.db.connection.raw("PRAGMA foreign_key_check"), []);
    const before = await snapshot(host);
    const raw = await host.db.query(LEAD).findMany({ populate: true }) as LmsRow[];
    const dryCounts: Record<string, number> = {};
    for (const row of raw) { const outcome = enrolmentBackfillOutcome(row); dryCounts[outcome] = (dryCounts[outcome] ?? 0) + 1; }
    assert.deepEqual(dryCounts, { APPLICANT: 1, REJECTED: 1, REVIEW: 2 });
    await old.close(); old = undefined;

    upgraded = await bootLmsDomainRuntime("admin_upgrade", { dialect, database, environment: { IDAMBOX_APP_LMS_ENABLED: "false" } });
    assert.deepEqual(await snapshot(upgraded.strapi), before);
    assert.equal((await upgraded.strapi.db.query(LEAD).findOne({ where: { documentId: pending.documentId } }) as LmsRow).lifecycleStatus, "APPLICANT");
    assert.equal((await upgraded.strapi.db.query(LEAD).findOne({ where: { documentId: rejected.documentId } }) as LmsRow).lifecycleStatus, "REJECTED");
    for (const lead of approved) assert.equal((await upgraded.strapi.db.query(LEAD).findOne({ where: { documentId: lead.documentId } }) as LmsRow).lifecycleStatus, null);
    const backfill = () => require(path.join(backend, "dist/src/lms/enrolment/backfill")) as typeof import("../src/lms/enrolment/backfill");
    assert.deepEqual(await backfill().inspectLmsEnrolmentBackfill(upgraded.strapi), { APPLICANT: 0, REJECTED: 0, ENROLLED: 0, REVIEW: 2, UNCHANGED: 2 });
    const after = await upgraded.strapi.db.query(LEAD).findMany({ populate: true, orderBy: { id: "asc" } });
    await backfill().backfillLmsEnrolments(upgraded.strapi);
    assert.deepEqual(await upgraded.strapi.db.query(LEAD).findMany({ populate: true, orderBy: { id: "asc" } }), after);
    process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    await upgraded.restart();
    assert.deepEqual(await snapshot(upgraded.strapi), before);
    assert.deepEqual(await upgraded.strapi.db.query(LEAD).findMany({ populate: true, orderBy: { id: "asc" } }), after);
    const approval = require(path.join(backend, "dist/src/lms/enrolment/approve")) as typeof import("../src/lms/enrolment/approve");
    const restore = approval.setEnrolmentProvisionerForTests(upgraded.strapi, async () => { throw new Error("REPLAY_MUST_NOT_PROVISION"); });
    try {
      for (const lead of approved) await approval.approveEnrolment(upgraded.strapi, admin.id, { params: { enrolmentId: lead.documentId }, body: { data: {} } });
    } finally { restore(); }
    assert.deepEqual(await snapshot(upgraded.strapi), before);
    const { contactPendingIds } = require(path.join(backend, "dist/src/lms/admin/enrolments/reads")) as typeof import("../src/lms/admin/enrolments/reads");
    assert.deepEqual(await contactPendingIds(upgraded.strapi, true), []);
    assert.equal((await contactPendingIds(upgraded.strapi, false)).length, 4);
    const contactMeta = upgraded.strapi.db.metadata.get(LEAD);
    const contactColumn = (contactMeta.attributes.pendingContacts as { columnName: string }).columnName;
    await upgraded.strapi.db.connection(contactMeta.tableName).where({ id: pending.id }).update({ [contactColumn]: JSON.stringify([{ decisionEventId: "d".repeat(24), action: "ENROLMENT_REJECTED", createdAt: "2026-12-01T00:00:00.000Z", summary: "Contact needed", reason: "Private fixture", recipient: { name: "Family", phone: null, email: "private@example.test" } }]) });
    assert.deepEqual(await contactPendingIds(upgraded.strapi, true), [pending.id]);
    assert.equal((await contactPendingIds(upgraded.strapi, false)).length, 3);
    // A reviewed partially upgraded tuple is evidence; a closed row is never reopened by migration.
    const current = upgraded.strapi;
    const leadMeta = current.db.metadata.get(LEAD);
    const lifecycleColumn = (leadMeta.attributes.lifecycleStatus as { columnName: string }).columnName;
    const closedColumn = (leadMeta.attributes.closedAt as { columnName: string }).columnName;
    await current.db.connection(leadMeta.tableName).where({ id: approved[0].id }).update({ [lifecycleColumn]: "WITHDRAWN", [closedColumn]: "2026-12-01T00:00:00.000Z" });
    const placed = await current.db.query("api::lms-class.lms-class").findOne({ where: { id: classes[1].id }, populate: ["academicPeriod", "subjectLevel"] }) as LmsRow;
    for (const [field, id] of [["lmsClass", placed.id], ["academicPeriod", (placed.academicPeriod as LmsRow).id], ["subjectLevel", (placed.subjectLevel as LmsRow).id]] as const) {
      const join = (leadMeta.attributes[field] as {joinTable: {name: string; joinColumn: {name: string}; inverseJoinColumn: {name: string}}}).joinTable;
      await current.db.connection(join.name).insert({ [join.joinColumn.name]: approved[1].id, [join.inverseJoinColumn.name]: id });
    }
    assert.deepEqual(await backfill().inspectLmsEnrolmentBackfill(current), { APPLICANT: 0, REJECTED: 0, ENROLLED: 1, REVIEW: 0, UNCHANGED: 3 });
    await backfill().backfillLmsEnrolments(current);
    assert.deepEqual(await backfill().inspectLmsEnrolmentBackfill(current), { APPLICANT: 0, REJECTED: 0, ENROLLED: 0, REVIEW: 0, UNCHANGED: 4 });
    assert.deepEqual(await snapshot(current), before);
    const recorded = await current.db.query(LEAD).findMany({ populate: true, orderBy: {id: "asc"} });
    await upgraded.restart();
    assert.deepEqual(await upgraded.strapi.db.query(LEAD).findMany({ populate: true, orderBy: {id: "asc"} }), recorded);
    // Approval replay evidence survives, and both physical subject columns migrate together.
    for (const lead of approved) assert.ok(await upgraded.strapi.db.query(EVENT).findOne({ where: { dedupeKey: `enrolment:${lead.documentId}:APPROVED` } }));
    const eventMeta = upgraded.strapi.db.metadata.get(EVENT);
    for (const field of ["userId", "userDocumentId"]) {
      const name = (eventMeta.attributes[field] as { columnName: string }).columnName;
      assert.equal((await upgraded.strapi.db.getConnection(eventMeta.tableName).columnInfo(name)).nullable, true);
    }
  } finally {
    await old?.close(); await upgraded?.close(); await release.cleanup(); await database.cleanup();
  }
});
