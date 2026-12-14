import type { Core, UID } from "@strapi/strapi";
import { LmsDomainError } from "./rules";

const TEST = "api::lms-online-test.lms-online-test";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const CHILDREN = [ASSIGNMENT, "api::lms-online-test-question.lms-online-test-question", "api::lms-online-test-passage.lms-online-test-passage"];
const refuse = (): never => { throw new LmsDomainError("LMS_MODULE_AUTHORING_ONLY", "Strapi admin authoring accepts MODULE tests only."); };
type Row = Record<string, unknown>;

/** Request-scoped restriction only: portal mutations retain their own actor/capability guards.
 * Internal fixtures, migrations and placement services do not acquire Strapi-admin authority.
 */
export function registerModuleAdminGuard(host: Core.Strapi, translate: (error: unknown) => unknown): void {
  const active = () => /^\/(?:content-manager(?:\/|$)|lms(?:\/|$))/.test(host.requestContext?.get()?.path ?? "");
  const relationFields = (uid: string) => Object.entries(host.contentTypes[uid as UID.ContentType]?.attributes ?? {})
    .filter(([, value]) => [TEST, ...CHILDREN].includes((value as { target?: string }).target ?? ""))
    .map(([name, value]) => [name, (value as unknown as { target: string }).target] as const);
  const relevant = (uid: string) => uid === TEST || CHILDREN.includes(uid) || relationFields(uid).length > 0;
  async function checkTarget(uid: string, value: unknown): Promise<void> {
    if (value == null) return;
    if (Array.isArray(value)) { for (const item of value) await checkTarget(uid, item); return; }
    if (typeof value === "object") {
      const row = value as Row;
      if ("documentId" in row || "id" in row) return checkTarget(uid, row.documentId ?? row.id);
      for (const key of ["connect", "set", "disconnect"]) if (key in row) await checkTarget(uid, row[key]);
      return;
    }
    const where = typeof value === "number" ? { id: value } : { documentId: value };
    const row = await host.db.query(uid as UID.ContentType).findOne({ where, ...(uid !== TEST ? { populate: ["onlineTest"] } : {}) });
    if (row && (uid === TEST ? row.testType : row.onlineTest?.testType) !== "MODULE") refuse();
  }
  async function guard(uid: string, current: Row | null, data: Row = {}, deleting = false) {
    if (uid === TEST && ((current && current.testType !== "MODULE") || ("testType" in data && data.testType !== "MODULE") || (!current && data.testType !== "MODULE"))) refuse();
    if (CHILDREN.includes(uid) && current?.onlineTest) await checkTarget(TEST, current.onlineTest);
    for (const [field, target] of relationFields(uid)) {
      if (field in data) {
        // A set/disconnect must also check the relation being removed.
        if (current?.[field]) await checkTarget(target, current[field]);
        await checkTarget(target, data[field]);
      } else if (deleting && current?.[field]) await checkTarget(target, current[field]);
    }
  }
  async function safe(uid: string, where: Row | undefined, data: unknown, deleting = false) {
    if (!active() || !relevant(uid)) return;
    try {
      const populate = relationFields(uid).map(([field]) => field);
      const rows = where ? await host.db.query(uid as UID.ContentType).findMany({ where, populate }) : [null];
      for (const row of rows) await guard(uid, row, (data ?? {}) as Row, deleting);
    } catch (error) { throw translate(error); }
  }
  const lifecycle = async (event: { action: string; model: { uid: string }; params: { where?: Row; data?: Row | Row[] } }) => {
    if (!active()) return;
    if (event.action === "beforeCreateMany") {
      for (const data of Array.isArray(event.params.data) ? event.params.data : []) await safe(event.model.uid, undefined, data);
    } else await safe(event.model.uid, event.action === "beforeCreate" ? undefined : event.params.where ?? {}, event.params.data, /Delete/.test(event.action));
  };
  host.db.lifecycles.subscribe({ models: Object.keys(host.contentTypes).filter(relevant),
    beforeCreate: lifecycle, beforeUpdate: lifecycle, beforeDelete: lifecycle,
    beforeCreateMany: lifecycle, beforeUpdateMany: lifecycle, beforeDeleteMany: lifecycle });
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (manager) for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[method];
    manager[method] = async function (uid, id, data, ...rest) {
      await safe(String(uid), { id }, data, method === "deleteRelations");
      return original.call(this, uid, id, data, ...rest);
    };
  }
}
