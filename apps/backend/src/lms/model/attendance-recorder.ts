import { AsyncLocalStorage } from "node:async_hooks";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { assertNoSelfAdministration, requireAdminActor, type AdminActor } from "../audit/admin-context";
import { requireAdminRequestMutation } from "../audit/replay";
import { persistedRelationIds } from "./effective-relations";
import { LmsDomainError } from "./rules";
import { isWithinTransaction } from "../../platform/database-transaction";

const ATTENDANCE = "api::lms-attendance.lms-attendance";
export const ADMIN_CORRECT_ROLL = "PUT:/api/v1/lms/admin/sessions/{sessionId}/roll";
type Scope = { host: Core.Strapi; trx: Knex.Transaction; active: boolean };
const adminRecorders = new AsyncLocalStorage<Scope & { session: string; students: ReadonlySet<string>; recorder: string }>();
const tutorRecorders = new AsyncLocalStorage<Scope & { session?: string; recorder?: string }>();
/** Internal trusted Tutor writer; the route supplies its admitted caller after locks/window/member checks. */
export async function withTutorRecorder<T>(host: Core.Strapi, session: string, recorder: string, write: () => Promise<T>) {
  if (!host.db.inTransaction()) throw new LmsDomainError("LMS_ATTENDANCE_RECORDER_REQUIRED", "A locked roll transaction is required.");
  const cap = { host, trx: (await host.db.transaction()).get(), session, recorder, active: true };
  try { return await tutorRecorders.run(cap, write); } finally { cap.active = false; }
}
/** Internal seed seam, like withSeedClassMemberships. Never called by a request handler. */
export async function withSeedAttendance<T>(host: Core.Strapi, write: () => Promise<T>) {
  return host.db.transaction(async ({ trx }) => {
    const cap = { host, trx, active: true };
    try { return await tutorRecorders.run(cap, write); } finally { cap.active = false; }
  });
}
export async function attendanceRecorderMatches(host: Core.Strapi, session: string, student: string, recorder?: string) {
  if (recorder && await adminRecorderMatches(host, session, student, recorder)) return true;
  const cap = tutorRecorders.getStore();
  return await active(host, cap) && (cap!.session === undefined || (cap!.session === session && cap!.recorder === recorder));
}
export const attendanceDocumentWrite = new AsyncLocalStorage<Scope & { documentId?: string; creating: boolean }>();
async function active(host: Core.Strapi, cap: Scope | undefined) {
  return !!cap?.active && cap.host === host && await isWithinTransaction(host, cap.trx);
}

/** Issued only inside the admitted, locked replay mutation; no input flag or ambient Role grants this exception. */
export async function withAdminRecorder<T>(host: Core.Strapi, actor: AdminActor, session: string, students: readonly string[], write: () => Promise<T>) {
  await requireAdminRequestMutation(host, actor);
  const stored = await requireAdminActor(host, actor);
  if (actor.operation !== ADMIN_CORRECT_ROLL) throw new LmsDomainError("LMS_ADMIN_CONTEXT_REQUIRED", "Roll correction admission is required.");
  assertNoSelfAdministration(stored, { personDocumentIds: students });
  const cap = { host, trx: (await host.db.transaction()).get(), session, students: new Set(students), recorder: actor.documentId, active: true };
  try { return await adminRecorders.run(cap, write); } finally { cap.active = false; }
}
export async function adminRecorderMatches(host: Core.Strapi, session: string, student: string, recorder: string) {
  const cap = adminRecorders.getStore();
  return await active(host, cap) && cap!.session === session && cap!.students.has(student) && cap!.recorder === recorder && student !== recorder;
}

/** Raw/bulk writes never inherit Document Service validation. Inverse writes cannot borrow its owning-row scope. */
export function registerAttendanceRecorderGuard(host: Core.Strapi, translate: (error: unknown) => unknown) {
  const fail = (): never => { throw translate(new LmsDomainError("LMS_ATTENDANCE_RECORDER_REQUIRED", "Use the validated roll recorder.")); };
  const schemas = () => (host.contentTypes ?? {}) as unknown as Record<string, { attributes?: Record<string, { target?: string }> }>;
  const inverseKeys = (uid: string) => Object.entries(schemas()[uid]?.attributes ?? {}).filter(([, attr]) => attr.target === ATTENDANCE).map(([key]) => key);
  const guard = async (uid: string, id: unknown, data: Record<string, unknown>, attach = false) => {
    if (inverseKeys(uid).some(key => key in data)) fail();
    if (uid !== ATTENDANCE) return;
    const cap = attendanceDocumentWrite.getStore();
    if (!await active(host, cap)) fail();
    const row = await host.db.query(ATTENDANCE).findOne({ where: { id }, select: ["documentId"] });
    // Strapi assigns documentId after beforeCreate. Only initial attach can bind the freshly inserted row.
    if (attach && cap!.creating && cap!.documentId === undefined && row) cap!.documentId = row.documentId;
    if (!row || cap!.documentId !== row.documentId) fail();
  };
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (manager) for (const method of ["attachRelations", "updateRelations"]) {
    const original = manager[method];
    manager[method] = async function(uid, id, raw, ...rest) {
      await guard(String(uid), id, (raw ?? {}) as Record<string, unknown>, method === "attachRelations");
      return original.call(this, uid, id, raw, ...rest);
    };
  }
  const guardDelete = async (uid: string, where: never) => {
    if (uid === ATTENDANCE) fail();
    const keys = inverseKeys(uid);
    if (!keys.length) return;
    const rows = await host.db.query(uid as UID.ContentType).findMany({ where, populate: keys });
    if (rows.some(row => keys.some(key => persistedRelationIds(row[key]).length))) fail();
  };
  if (manager?.deleteRelations) {
    const original = manager.deleteRelations;
    manager.deleteRelations = async function(uid, id, ...rest) {
      await guardDelete(String(uid), { id } as never);
      return original.call(this, uid, id, ...rest);
    };
  }
  type Event = { model: { uid: string }; params: { where?: never; data?: Record<string, unknown> } };
  const update = async (event: Event) => {
    const uid = event.model.uid, data = event.params.data ?? {};
    if (uid !== ATTENDANCE && !inverseKeys(uid).some(key => key in data)) return;
    if (uid !== ATTENDANCE || !await active(host, attendanceDocumentWrite.getStore())) fail();
    const rows = await host.db.query(uid as UID.ContentType).findMany({ where: event.params.where, select: ["id"] });
    for (const row of rows) await guard(uid, row.id, data);
  };
  host.db.lifecycles.subscribe({ models: Object.keys(schemas()).filter(uid => uid === ATTENDANCE || inverseKeys(uid).length),
    beforeCreate: async (event: Event) => {
      if (inverseKeys(event.model.uid).some(key => key in (event.params.data ?? {}))) fail();
      if (event.model.uid === ATTENDANCE) {
        const cap = attendanceDocumentWrite.getStore();
        if (!cap?.creating || !await active(host, cap)) fail();
      }
    }, beforeCreateMany: (event: Event) => { if (event.model.uid === ATTENDANCE || inverseKeys(event.model.uid).some(key => key in (event.params.data ?? {}))) fail(); },
    beforeUpdate: update, beforeUpdateMany: update,
    beforeDelete: (event: Event) => guardDelete(event.model.uid, event.params.where as never),
    beforeDeleteMany: (event: Event) => guardDelete(event.model.uid, event.params.where as never),
  });
}
