import { AsyncLocalStorage } from "node:async_hooks";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { requireAdminActor, type AdminActor } from "../audit/admin-context";
import { LmsDomainError, type LmsRow } from "../model/rules";
import { isWithinTransaction } from "../../platform/database-transaction";

const CLASS = "api::lms-class.lms-class";
const LEAD = "api::lms-enrolment.lms-enrolment";
type Intent = { host: Core.Strapi; trx: Knex.Transaction; classId?: number; active: boolean };
const writes = new AsyncLocalStorage<Intent>();

async function trusted(host: Core.Strapi, id?: unknown): Promise<boolean> {
  const cap = writes.getStore();
  return !!cap && cap.active && cap.host === host && (cap.classId === undefined || cap.classId === id)
    && await isWithinTransaction(host, cap.trx);
}

/** Bootstrap and fixture callers explicitly scope their trusted seed writes to one transaction. */
export async function withSeedClassMemberships<T>(host: Core.Strapi, write: () => Promise<T>): Promise<T> {
  return host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    const cap: Intent = { host, trx, active: true };
    try { return await writes.run(cap, write); } finally { cap.active = false; }
  });
}

/** Caller holds the learner lock. Only another ENROLLED row can require retaining access. */
export async function membershipRequired(host: Core.Strapi, learnerId: string, classId: string, excludingEnrolmentId: string): Promise<boolean> {
  return !!await host.db.query(LEAD).findOne({ where: { documentId: { $ne: excludingEnrolmentId },
    provisionedUser: { documentId: learnerId }, lmsClass: { documentId: classId }, enrolmentStatus: "APPROVED", lifecycleStatus: "ENROLLED" }, select: ["id"] });
}

/** The lifecycle row is persisted first, in the caller's transaction; a body cannot confer membership authority. */
export async function connectEnrolledLearner(host: Core.Strapi, actor: AdminActor, enrolmentId: string) {
  await requireAdminActor(host, actor);
  if (!host.db.inTransaction() || !["POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer"].includes(actor.operation)) throw new Error("LMS_MEMBERSHIP_WRITE_FORBIDDEN");
  const lead = await host.db.query(LEAD).findOne({ where: { documentId: enrolmentId }, populate: ["provisionedUser", "lmsClass"] });
  if (lead?.enrolmentStatus !== "APPROVED" || lead.lifecycleStatus !== "ENROLLED" || !lead.provisionedUser || !lead.lmsClass) throw new Error("LMS_ENROLLED_MEMBERSHIP_REQUIRED");
  const cap: Intent = { host, trx: (await host.db.transaction()).get(), classId: lead.lmsClass.id, active: true };
  try {
    await writes.run(cap, () => host.documents(CLASS).update({ documentId: lead.lmsClass.documentId,
      data: { students: { connect: [lead.provisionedUser.documentId] } } }));
  } finally { cap.active = false; }
}

const refuse = (): never => { throw new LmsDomainError("LMS_MEMBERSHIP_WRITE_FORBIDDEN", "Class membership requires a trusted enrolment workflow."); };

/** Covers database writes and relation-manager calls, including future declared inverses. */
export function registerClassMembershipGuard(host: Core.Strapi, translate: (error: unknown) => unknown) {
  // Every relation write in the application passes through here, CSRM's included: an unregistered
  // model (for example a disabled plugin) has no membership field, and the answer is cached per model.
  const fieldsByUid = new Map<string, string[]>();
  const field = (uid: string): string[] => {
    if (uid === CLASS) return ["students"];
    const cached = fieldsByUid.get(uid);
    if (cached) return cached;
    if (!host.db.metadata.has(uid)) return [];
    const attrs = host.db.metadata.get(uid).attributes ?? {};
    const found = Object.entries(attrs).filter(([, raw]) => {
      const attr = raw as { target?: string; mappedBy?: string; inversedBy?: string };
      return attr.target === CLASS && (attr.mappedBy === "students" || attr.inversedBy === "students");
    }).map(([name]) => name);
    fieldsByUid.set(uid, found);
    return found;
  };
  const guard = async (uid: string, id: unknown, data: unknown, deleting: boolean) => {
    const fields = field(uid);
    if (!fields.length) return;
    const records = Array.isArray(data) ? data : [data];
    const changesMembership = records.some(value => value && typeof value === "object" && fields.some(key => key in value));
    if (!deleting && !changesMembership) return;
    if (await trusted(host, uid === CLASS ? id : null)) return;
    if (deleting) {
      const row = await host.db.query(uid as UID.ContentType).findOne({ where: { id }, populate: fields }) as LmsRow | null;
      if (!row || fields.every(key => !Array.isArray(row[key]) || !(row[key] as unknown[]).length)) return;
    }
    try { refuse(); } catch (error) { throw translate(error); }
  };
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (manager) for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[method];
    manager[method] = async function (uid, id, data, ...rest) {
      await guard(String(uid), id, data, method === "deleteRelations");
      return original.call(this, uid, id, data, ...rest);
    };
  }
  host.db.lifecycles.subscribe({
    models: [...new Set([CLASS, ...Object.keys(host.contentTypes ?? {}).filter(uid => field(uid).length > 0)])],
    beforeCreate: event => guard(event.model.uid, undefined, event.params.data, false),
    beforeUpdate: async event => {
      if (!field(event.model.uid).some(key => key in (event.params.data ?? {}))) return;
      const row = await host.db.query(event.model.uid as UID.ContentType).findOne({ where: event.params.where, select: ["id"] });
      return guard(event.model.uid, row?.id, event.params.data, false);
    },
    beforeDelete: async event => {
      if (!field(event.model.uid).length) return;
      const row = await host.db.query(event.model.uid as UID.ContentType).findOne({ where: event.params.where, select: ["id"] });
      return guard(event.model.uid, row?.id, undefined, true);
    },
    beforeCreateMany: event => guard(event.model.uid, undefined, event.params.data, false),
    beforeUpdateMany: event => guard(event.model.uid, undefined, event.params.data, false),
    beforeDeleteMany: async event => {
      const fields = field(event.model.uid);
      if (!fields.length) return;
      const rows = await host.db.query(event.model.uid as UID.ContentType).findMany({ where: event.params.where, select: ["id"] });
      for (const row of rows) await guard(event.model.uid, row.id, undefined, true);
    },
  });
}

const CLOSING: Record<string, string> = { "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw": "WITHDRAWN",
  "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer": "TRANSFERRED" };

/** Withdrawal and transfer retain the historical class reference; only an unneeded access link is disconnected. */
export async function disconnectClosedLearner(host: Core.Strapi, actor: AdminActor, enrolmentId: string): Promise<boolean> {
  await requireAdminActor(host, actor);
  const closed = CLOSING[actor.operation];
  if (!host.db.inTransaction() || !closed) throw new Error("LMS_MEMBERSHIP_WRITE_FORBIDDEN");
  const lead = await host.db.query(LEAD).findOne({ where: { documentId: enrolmentId }, populate: ["provisionedUser", "lmsClass"] });
  if (lead?.enrolmentStatus !== "APPROVED" || lead.lifecycleStatus !== closed || !lead.provisionedUser) throw new Error("LMS_WITHDRAWN_MEMBERSHIP_REQUIRED");
  if (!lead.lmsClass || await membershipRequired(host, lead.provisionedUser.documentId, lead.lmsClass.documentId, enrolmentId)) return false;
  const cap: Intent = { host, trx: (await host.db.transaction()).get(), classId: lead.lmsClass.id, active: true };
  try {
    await writes.run(cap, () => host.documents(CLASS).update({ documentId: lead.lmsClass.documentId,
      data: { students: { disconnect: [lead.provisionedUser.documentId] } } }));
    return true;
  } finally { cap.active = false; }
}

/** Retained name for the 21-05 callers. */
export const disconnectWithdrawnLearner = disconnectClosedLearner;

/** The bootstrap/fixture capability also owns seeded Tutor assignments. */
export async function seedClassMembershipWrite(host: Core.Strapi): Promise<boolean> {
  return writes.getStore()?.classId === undefined && await trusted(host);
}
