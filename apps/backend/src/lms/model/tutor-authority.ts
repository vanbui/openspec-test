import { consumeImportClassWrite } from "./import-class";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { LmsDomainError } from "./rules";
import { seedClassMembershipWrite } from "../enrolment/membership";
import { isWithinTransaction } from "../../platform/database-transaction";

const USER = "api::idambox-user.idambox-user", ROLE = "api::role.role", CLASS = "api::lms-class.lms-class";
type Authority = { host: Core.Strapi; trx: Knex.Transaction; uid: string; documentId?: string; active: boolean };
const roleWrites = new AsyncLocalStorage<Authority>();
const tutorWrites = new AsyncLocalStorage<Authority>();
const fail = (): never => { throw new LmsDomainError("LMS_OPERATIONAL_WRITE_FORBIDDEN", "LMS Roles and class Tutors require their trusted workflow."); };
async function authorized(host: Core.Strapi, storage: AsyncLocalStorage<Authority>, uid: string, id: unknown) {
  const cap = storage.getStore();
  if (!cap?.active || cap.host !== host || cap.uid !== uid || !await isWithinTransaction(host, cap.trx)) return false;
  if (!cap.documentId) return true; // Internal Document Service create; beforeCreate binds its generated documentId.
  const row = await host.db.query(uid as UID.ContentType).findOne({ where: { id }, select: ["documentId"] });
  return row?.documentId === cap.documentId;
}
async function scope<T>(host: Core.Strapi, storage: AsyncLocalStorage<Authority>, uid: string, documentId: string | undefined, work: () => Promise<T>) {
  if (!host.db.inTransaction()) return fail();
  const cap: Authority = { host, trx: (await host.db.transaction()).get(), uid, documentId, active: true };
  try { return await storage.run(cap, work); } finally { cap.active = false; }
}

/** Called only inside the identity-owner middleware, after its own checks. The Document Service still records grants. */
export async function withLmsRoleDocumentWrite<T>(host: Core.Strapi, uid: string, documentId: string | undefined, work: () => Promise<T>, data: Record<string, unknown> = {}) {
  // A request cannot turn Content Manager into another operational workflow. Internal IAM,
  // bootstrap and fixture calls still pass the full identity-owner guard before reaching here.
  const request = host.requestContext?.get();
  const intent = requestRoleIntent.getStore();
  if (request && !(intent?.host === host && uid === USER && documentId === intent.user)) {
    // Platform superusers may administer Administrator standing, through the normal identity
    // boundary. They do not get a second Tutor or Parent workflow in Content Manager.
    const adminId = request.state?.user?.id;
    const admin = adminId ? await host.db.query("admin::user").findOne({ where: { id: adminId }, populate: ["roles"] }) : null;
    let administratorOnly = false;
    if (admin?.roles?.some((role: { code?: string }) => role.code === "strapi-super-admin") && documentId) {
      if (uid === USER && "roles" in data) {
        const user = await host.db.query(USER).findOne({ where: { documentId }, populate: ["roles"] });
        const before = (user?.roles ?? []).map((r: any) => r.documentId) as string[];
        const after = await afterIds(host, ROLE, before, data.roles);
        const changed = [...new Set([...before, ...after])].filter(id => before.includes(id) !== after.includes(id));
        const lms = await host.db.query(ROLE).findMany({ where: { documentId: { $in: changed }, application: { slug: "lms" } } });
        administratorOnly = lms.every(r => r.name === "LMS Administrator" && r.birthright === false);
      } else if (uid === ROLE && "idamboxUsers" in data) {
        const role = await host.db.query(ROLE).findOne({ where: { documentId, name: "LMS Administrator", birthright: false, application: { slug: "lms" } } });
        administratorOnly = !!role;
      }
    }
    if (!administratorOnly) return work();
  }
  return scope(host, roleWrites, uid, documentId, work);
}
const requestRoleIntent = new AsyncLocalStorage<{ host: Core.Strapi; user: string }>();
export async function writeTutorRole(host: Core.Strapi, actor: import("../audit/admin-context").AdminActor, user: string, role: string, revoke: boolean) {
  const { requireAdminRequestMutation } = await import("../audit/replay");
  await requireAdminRequestMutation(host, actor);
  const expected = `POST:/api/v1/lms/admin/people/{personId}/tutor_role${revoke ? "/revoke" : ""}`;
  if (actor.operation !== expected || actor.documentId === user) return fail();
  const stored = await host.db.query(ROLE).findOne({ where: { documentId: role, name: "Tutor", birthright: false, application: { slug: "lms" } } });
  if (!stored) return fail();
  const target = await host.db.query(USER).findOne({ where: { documentId: user } });
  return requestRoleIntent.run({ host, user }, () => host.documents(USER).update({ documentId: user, data: {
    roles: { [revoke ? "disconnect" : "connect"]: [role] }, updatedAt: new Date(Math.max(Date.now(), new Date(target.updatedAt).getTime() + 1)).toISOString(),
  } } as never));
}
/** Family service owns exactly an additive Parent grant; linking and provisioning may grant before creating the link. */
export async function writeParentRole(host: Core.Strapi, user: string, role: string): Promise<unknown> {
  if (!host.db.inTransaction()) return host.db.transaction(() => writeParentRole(host, user, role));
  const stored = await host.db.query(ROLE).findOne({ where: { documentId: role, name: "Parent", birthright: false, application: { slug: "lms" } } });
  if (!stored) return fail();
  return requestRoleIntent.run({ host, user }, () => host.documents(USER).update({ documentId: user, data: { roles: { connect: [role] } } }));
}

/** Revocation only: the locked target must already have lost its explicit Tutor Role. */
export async function detachRevokedTutor(host: Core.Strapi, actor: import("../audit/admin-context").AdminActor, userId: string, classId: string) {
  await (await import("../audit/replay")).requireAdminRequestMutation(host, actor);
  if (actor.operation !== "POST:/api/v1/lms/admin/people/{personId}/tutor_role/revoke" || actor.documentId === userId) return fail();
  const user = await host.db.query(USER).findOne({ where: { documentId: userId }, populate: { roles: { populate: ["application"] } } });
  if (!user || user.roles.some((r: any) => r.name === "Tutor" && r.birthright === false && r.application?.slug === "lms")) return fail();
  return scope(host, tutorWrites, CLASS, classId, () => host.documents(CLASS).update({ documentId: classId, data: { tutors: { disconnect: [userId] } } }));
}

/** Shared operational validator, including future audited CLASSES import writers. No capability is issued here.
 * Callers lock people before classes, then decide from transaction-local rows (never membership resolution).
 */
export async function validateOperationalTutors(host: Core.Strapi, actor: import("../audit/admin-context").AdminActor,
  before: string[], after: string[]) {
  const { assertNoSelfAdministration, requireAdminActor } = await import("../audit/admin-context");
  assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: after.filter(id => !before.includes(id)) });
  if (after.length > 20 || new Set(after).size !== after.length) return (await import("../enrolment/lifecycle")).refuse(400, "INVALID_TUTOR_SET", "Use at most twenty distinct Tutors.");
  for (const id of after) {
    const person = await host.db.query(USER).findOne({ where: { documentId: id }, populate: { roles: { populate: ["application"] } } });
    const { refuse } = await import("../enrolment/lifecycle");
    if (!person) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    if (!await (await import("../admin/people/tutor-role")).isAdministrableTutorPerson(host, person)
      || !person.roles?.some((role: any) => role.name === "Tutor" && role.birthright === false && role.application?.slug === "lms"))
      return refuse(409, "PERSON_INELIGIBLE", "This person is not an eligible explicit LMS Tutor.");
  }
}

/** Exact audited assignment seam; raw, inverse and Content Manager writes never receive this scope. */
export async function writeOperationalTutors(host: Core.Strapi, actor: import("../audit/admin-context").AdminActor, classId: string, input: unknown) {
  await (await import("../audit/replay")).requireAdminRequestMutation(host, actor);
  if (actor.operation !== "PUT:/api/v1/lms/admin/classes/{classId}/tutors") return fail();
  const current = await host.db.query(CLASS).findOne({ where: { documentId: classId }, populate: ["tutors"] });
  if (!current) return (await import("../enrolment/lifecycle")).refuse(404, "NOT_FOUND", "LMS record was not found.");
  const { effectiveRelationIds, persistedRelationIds } = await import("./effective-relations");
  const before = persistedRelationIds(current.tutors), after = effectiveRelationIds(before, input);
  await validateOperationalTutors(host, actor, before, after);
  return scope(host, tutorWrites, CLASS, classId, () => host.documents(CLASS).update({ documentId: classId, data: {
    tutors: { set: after }, updatedAt: new Date(Math.max(Date.now(), new Date(current.updatedAt).getTime() + 1)).toISOString(),
  } } as never));
}

/** Resolve both Document Service documentIds and normalized entity-manager numeric ids. */
async function references(host: Core.Strapi, uid: string, value: unknown): Promise<string[]> {
  const result: string[] = [];
  for (const ref of Array.isArray(value) ? value : value == null ? [] : [value]) {
    const key = ref && typeof ref === "object" ? (ref as any).documentId ?? (ref as any).id : ref;
    const row = await host.db.query(uid as UID.ContentType).findOne({ where: typeof key === "number" ? { id: key } : { documentId: key }, select: ["documentId"] });
    if (!row) return fail();
    result.push(row.documentId);
  }
  return result;
}
export async function afterIds(host: Core.Strapi, uid: string, before: string[], input: unknown) {
  if (input === undefined) return before;
  if (input && typeof input === "object" && !Array.isArray(input) && !('id' in input) && !('documentId' in input)) {
    const delta = input as Record<string, unknown>;
    if (Object.keys(delta).some(key => !["set", "connect", "disconnect"].includes(key))) return fail();
    const set = new Set("set" in delta ? await references(host, uid, delta.set) : before);
    for (const id of await references(host, uid, delta.disconnect)) set.delete(id);
    for (const id of await references(host, uid, delta.connect)) set.add(id);
    return [...set];
  }
  return references(host, uid, input);
}

/** User/Role writes are admitted by the identity boundary; raw persistence cannot bypass it. */
export function registerTutorAuthorityGuard(host: Core.Strapi, translate: (error: unknown) => unknown) {
  const fieldsCache = new Map<string, { roles: string[]; tutors: string[] }>();
  const schemas = () => (host.contentTypes ?? {}) as unknown as Record<string, { attributes?: Record<string, unknown> }>;
  const scan = (uid: string, attrs: Record<string, unknown>) => {
    const result = { roles: [] as string[], tutors: [] as string[] };
    for (const [key, raw] of Object.entries(attrs)) {
      const attr = raw as { target?: string; mappedBy?: string; inversedBy?: string };
      if ((uid === USER && key === "roles") || (uid === ROLE && ["idamboxUsers", "application", "name", "birthright"].includes(key))) result.roles.push(key);
      if ((uid === CLASS && key === "tutors") || (attr.target === CLASS && [attr.mappedBy, attr.inversedBy].includes("tutors"))) result.tutors.push(key);
    }
    return result;
  };
  // Runtime lookups (metadata is loaded by then) are cached per model, misses included.
  const fields = (uid: string) => {
    if (!fieldsCache.has(uid)) {
      const attrs = schemas()[uid]?.attributes ?? (host.db.metadata.has(uid) ? host.db.metadata.get(uid).attributes ?? {} : {});
      fieldsCache.set(uid, scan(uid, attrs));
    }
    return fieldsCache.get(uid)!;
  };
  const guard = async (uid: string, id: unknown, data: unknown, deleting = false, stage?: "create" | "attach") => {
    // Deleting a whole IdamBox User is the identity owner's decision (IAM guards it) and only removes access.
    if (deleting && uid === USER) return;
    const field = fields(uid);
    if (!field.roles.length && !field.tutors.length) return;
    const values = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
    if (field.tutors.some(key => deleting || key in values)) {
      if (!await seedClassMembershipWrite(host) && !await authorized(host, tutorWrites, uid, id)
        && !(!deleting && await consumeImportClassWrite(host, uid, id, data, stage))) {
        const row = deleting ? await host.db.query(uid as UID.ContentType).findOne({ where: { id }, populate: field.tutors }) : null;
        if (!deleting || field.tutors.some(key => row?.[key]?.length)) return fail();
      }
    }
    if (!field.roles.some(key => deleting || key in values)) return;
    if (await authorized(host, roleWrites, uid, id)) return;
    const row = id == null ? null : await host.db.query(uid as UID.ContentType).findOne({ where: { id }, populate: field.roles.filter(key => !["name", "birthright"].includes(key)) });
    const lmsRoles = await host.db.query(ROLE).findMany({ where: { application: { slug: "lms" } }, select: ["documentId"] });
    const lms = new Set(lmsRoles.map(r => r.documentId));
    if (uid === ROLE) {
      const before = (row?.idamboxUsers ?? []).map((r: any) => r.documentId);
      const after = deleting ? [] : await afterIds(host, USER, before, values.idamboxUsers);
      const applicationIds = await afterIds(host, "api::application.application", row?.application ? [row.application.documentId] : [], values.application);
      const lmsApplication = applicationIds.length ? await host.db.query("api::application.application").findOne({ where: { documentId: { $in: applicationIds }, slug: "lms" } }) : null;
      const changesMembers = before.length !== after.length || before.some((key: string) => !after.includes(key));
      if (row && (lms.has(row.documentId) || lmsApplication) && (["name", "birthright"].some(key => key in values && values[key] !== row[key])
          || ("application" in values && !applicationIds.includes(row.application?.documentId)))) return fail();
      if ((lms.has(row?.documentId) || lmsApplication) && (changesMembers || (!lms.has(row?.documentId) && after.length > 0))) return fail();
    } else {
      const before = (row?.roles ?? []).map((r: any) => r.documentId) as string[];
      const after = deleting ? [] : await afterIds(host, ROLE, before, values.roles);
      if ([...before, ...after].some(key => lms.has(key) && before.includes(key) !== after.includes(key))) return fail();
    }
  };
  const safe = async (uid: string, id: unknown, data: unknown, deleting = false, stage?: "create" | "attach") => {
    try { return await guard(uid, id, data, deleting, stage); } catch (error) { throw translate(error); }
  };
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (manager) for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[method];
    manager[method] = async function (uid, id, data, ...rest) {
      await safe(String(uid), id, data, method === "deleteRelations", method === "attachRelations" ? "attach" : undefined);
      return original.call(this, uid, id, data, ...rest);
    };
  }
  const lifecycle = async (event: any) => {
    const uid = event.model.uid;
    if (event.action === "beforeCreateMany") {
      for (const data of event.params.data ?? []) await safe(uid, undefined, data);
      return;
    }
    if (event.action === "beforeCreate") {
      await safe(uid, undefined, event.params.data, false, "create");
      const cap = roleWrites.getStore();
      if (cap?.active && cap.host === host && cap.uid === uid && !cap.documentId && typeof event.params.data?.documentId === "string") cap.documentId = event.params.data.documentId;
      return;
    }
    const f = fields(uid);
    if (!event.action.includes("Delete") && ![...f.roles, ...f.tutors].some(key => key in (event.params.data ?? {}))) return;
    const rows = await host.db.query(uid).findMany({ where: event.params.where, select: ["id"] });
    for (const row of rows) await safe(uid, row.id, event.params.data, event.action.includes("Delete"));
  };
  // Registration runs before database metadata loads, so the subscription reads content-type schemas and
  // leaves the runtime cache alone: caching a registration-time miss would subscribe the guard to nothing.
  host.db.lifecycles.subscribe({ models: Object.keys(schemas()).filter(uid => { const f = scan(uid, schemas()[uid]?.attributes ?? {}); return f.roles.length || f.tutors.length; }),
    beforeCreate: lifecycle, beforeUpdate: lifecycle, beforeDelete: lifecycle, beforeCreateMany: lifecycle, beforeUpdateMany: lifecycle, beforeDeleteMany: lifecycle });
}
