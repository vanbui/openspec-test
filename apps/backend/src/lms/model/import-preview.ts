import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { requireAdminRequestMutation } from "../audit/replay";
import type { AdminActor } from "../audit/admin-context";
import { LMS_IMPORT_PREVIEW_UID, refuseImportPreviewWrite } from "./people";

type Capability = { host: Core.Strapi; trx: Knex.Transaction; data: object; consumed: boolean; id?: number; active: boolean };
const creating = new AsyncLocalStorage<Capability>();
async function current(host: Core.Strapi) {
  const cap = creating.getStore();
  if (!cap?.active || cap.host !== host || !host.db.inTransaction() || (await host.db.transaction()).get() !== cap.trx) return refuseImportPreviewWrite();
  return cap;
}
/** Only the import mutation can issue this exact, single-create capability. Document Service stays closed. */
export async function createPrivatePreview(host: Core.Strapi, actor: AdminActor, data: Record<string, unknown>) {
  await requireAdminRequestMutation(host, actor);
  if (actor.operation !== "POST:/api/v1/lms/admin/imports/preview") return refuseImportPreviewWrite();
  const cap: Capability = { host, trx: (await host.db.transaction()).get(), data, consumed: false, active: true };
  try { return await creating.run(cap, () => host.db.query(LMS_IMPORT_PREVIEW_UID).create({ data })); }
  finally { cap.active = false; }
}
export function registerImportPreviewGuard(host: Core.Strapi, translate: (error: unknown) => unknown) {
  const fail = (): never => { try { refuseImportPreviewWrite(); } catch (error) { throw translate(error); } };
  // Framework private fields are not an admission rule for Content Manager. Even its super-admin
  // must use the owner-bound portal operation; internal services retain their private database reads.
  const read = () => {
    if (host.requestContext?.get()?.path?.toLowerCase().startsWith("/content-manager/"))
      throw Object.assign(new Error("LMS record was not found."), { status: 404, name: "NotFoundError", expose: true });
  };
  host.db.lifecycles.subscribe({ models: [LMS_IMPORT_PREVIEW_UID],
    beforeFindOne: read, beforeFindMany: read, beforeCount: read,
    beforeCreate: async event => {
      try { const cap = await current(host); if (cap.consumed || event.params.data !== cap.data) fail(); cap.consumed = true; }
      catch (error) { throw translate(error); }
    }, beforeUpdate: fail, beforeDelete: fail, beforeCreateMany: fail, beforeUpdateMany: fail, beforeDeleteMany: fail,
  });
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (manager) for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[method];
    manager[method] = async function(uid, id, data, ...rest) {
      if (uid === LMS_IMPORT_PREVIEW_UID) {
        try {
          const cap = await current(host);
          if (method !== "attachRelations" || !cap.consumed || cap.id !== undefined || typeof id !== "number" || data !== cap.data) fail();
          cap.id = id as number;
        } catch (error) { throw translate(error); }
      }
      return original.call(this, uid, id, data, ...rest);
    };
  }
}
