import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Core } from "@strapi/strapi";
import { auditActor } from "./lms-admin-admission";

export async function lifecycleFixture(host: Core.Strapi) {
  const load = (name: string) => require(path.resolve(host.dirs.dist.root, `src/${name}`));
  const lifecycle = load("lms/enrolment/lifecycle") as typeof import("../../src/lms/enrolment/lifecycle");
  const trials = load("lms/enrolment/trials") as typeof import("../../src/lms/enrolment/trials");
  const writer = load("lms/audit/event-log") as typeof import("../../src/lms/audit/event-log");
  const modules = { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") };
  const create = (uid: string, data: Record<string, unknown>) => host.documents(uid as never).create({ data } as never) as unknown as Promise<{ id: number; documentId: string; updatedAt: string }>;
  const USER = "api::idambox-user.idambox-user", LEAD = "api::lms-enrolment.lms-enrolment", CLASS = "api::lms-class.lms-class", SESSION = "api::lms-session.lms-session";
  let sequence = 0;
  const restore = load("lms/enrolment/approve").setEnrolmentProvisionerForTests(host, (instance: Core.Strapi, lead: { contactEmail: string }) => instance.documents(USER).create({ data: {
    username: lead.contactEmail, email: lead.contactEmail, displayName: "Lifecycle learner", accountStatus: "active", protected: false, grantsGeneration: 0 } }));
  const campus = await create("api::lms-campus.lms-campus", { name: "Lifecycle campus", code: "LIFECYCLE" });
  const period = await create("api::lms-academic-period.lms-academic-period", { year: 2099, periodType: "TERM", sequence: 1 });
  const subject = await create("api::lms-subject.lms-subject", { name: "Lifecycle subject" });
  const level = await create("api::lms-level.lms-level", { name: "Lifecycle level", value: 99 });
  const subjectLevel = await create("api::lms-subject-level.lms-subject-level", { subject: subject.documentId, level: level.documentId });
  const cls = await create(CLASS, { className: "Lifecycle class", campus: campus.documentId, subjectLevel: subjectLevel.documentId, academicPeriod: period.documentId });
  const admin = await create(USER, { username: "lifecycle-admin", email: "lifecycle-admin@example.test", displayName: "Administrator One", accountStatus: "active", protected: false, grantsGeneration: 0 });
  const actor = (suffix: string, person = admin) => auditActor(host, person.documentId, modules, `POST:/api/v1/lms/admin/enrolments/{enrolmentId}/${suffix}`, undefined, { enrolmentId: "a".repeat(24) });
  const read = (id: string) => host.db.query(LEAD).findOne({ where: { documentId: id }, populate: ["provisionedUser", "lmsClass", "trialSession", "placementAssignment"] });
  const input = (row: { updatedAt: string }) => ({ requestId: randomUUID(), expectedUpdatedAt: new Date(row.updatedAt).toISOString(), reason: "Family requested this change." });
  const waitlist = async () => {
    const row = await create(LEAD, { firstName: "Adult", lastName: "Learner", dateOfBirth: "1990-01-01", contactEmail: `lifecycle-${++sequence}@example.test`, campus: campus.documentId });
    await lifecycle.approveAdminEnrolment(host, await actor("approve"), row.documentId, { ...input(row), destination: "WAITLIST", academicPeriodId: period.documentId, subjectLevelId: subjectLevel.documentId });
    return read(row.documentId);
  };
  const session = () => create(SESSION, { lmsClass: cls.documentId, campus: campus.documentId, startsAt: new Date(Date.now() + 86_400_000 + ++sequence * 3600_000).toISOString(), endsAt: new Date(Date.now() + 86_400_000 + sequence * 3600_000 + 3600_000).toISOString() });
  const inject = async (uid: string, row: { id: number }, data: Record<string, unknown>) => {
    const meta = host.db.metadata.get(uid as never);
    await host.db.getConnection(meta.tableName).where("id", row.id).update(Object.fromEntries(Object.entries(data).map(([key, value]) => [(meta.attributes[key] as { columnName: string }).columnName, value])));
  };
  const link = async (row: { id: number }, field: string, target: { id: number }) => {
    const attr = host.db.metadata.get(LEAD).attributes[field] as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } };
    const table = attr.joinTable;
    const changed = await host.db.getConnection(table.name).where(table.joinColumn.name, row.id).update({ [table.inverseJoinColumn.name]: target.id });
    if (!changed) await host.db.getConnection(table.name).insert({ [table.joinColumn.name]: row.id, [table.inverseJoinColumn.name]: target.id });
  };
  const events = (id: string) => host.db.query("api::lms-event-log.lms-event-log").findMany({ where: { targetDocumentId: id }, orderBy: { id: "asc" } });
  return { serviceAdministrator: (persona: string, email: string) => serviceAdministrator(host, persona, email), load, lifecycle, trials, writer, create, USER, LEAD, CLASS, SESSION, campus, period, subjectLevel, cls, admin, actor, read, input, waitlist, session, inject, link, events, restore };
}


/** Self-service cases retain the actual stored Role composition, including the combined administrator. */
export async function serviceAdministrator(host: Core.Strapi, persona: string, email: string) {
  const create = (uid: string, data: Record<string, unknown>) => host.documents(uid as never).create({ data } as never) as unknown as Promise<{ id: number; documentId: string; updatedAt: string }>;
  const app = await host.db.query("api::application.application").findOne({ where: { slug: "lms" } })
    ?? await create("api::application.application", { name: "LMS", slug: "lms", applicationStatus: "active" });
  const names = persona === "Administrator Two" ? ["LMS Administrator", "Tutor", "Parent"] : ["LMS Administrator"];
  const roles = [];
  for (const name of names) roles.push(await host.db.query("api::role.role").findOne({ where: { name, application: { documentId: app.documentId } } })
    ?? await create("api::role.role", { name, birthright: false, application: app.documentId }));
  const person = await create("api::idambox-user.idambox-user", { username: email, email, displayName: persona, accountStatus: "active", protected: false, grantsGeneration: 0, roles: roles.map(role => role.documentId) });
  const stored = await host.db.query("api::idambox-user.idambox-user").findOne({ where: { id: person.id }, populate: ["roles"] });
  assert.deepEqual(stored.roles.map((role: { name: string }) => role.name).sort(), [...names].sort());
  return person;
}
