import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { requireAdminRequestMutation } from "../audit/replay";
import type { AdminActor } from "../audit/admin-context";
import { LMS_IMPORT_PREVIEW_UID, refuseImportPreviewWrite } from "./people";
import { isWithinTransaction } from "../../platform/database-transaction";

type Capability = { host: Core.Strapi; trx: Knex.Transaction; data: object; consumed: boolean; id?: number; active: boolean };
const creating = new AsyncLocalStorage<Capability>();
async function current(host: Core.Strapi) {
  const cap = creating.getStore();
  if (!cap?.active || cap.host !== host || !await isWithinTransaction(host, cap.trx)) return refuseImportPreviewWrite();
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

type CommitCapability = { host: Core.Strapi; trx: Knex.Transaction; id: number; data: object; consumed: boolean; related: boolean; active: boolean };
const committing = new AsyncLocalStorage<CommitCapability>();
/** Exact READY transition, available only inside the audited commit mutation. */
export async function commitPrivatePreview(host: Core.Strapi, actor: AdminActor, id: number, summary: object) {
  await requireAdminRequestMutation(host, actor);
  if (actor.operation !== "POST:/api/v1/lms/admin/imports/{previewId}/commit") return refuseImportPreviewWrite();
  const stored = await host.db.query(LMS_IMPORT_PREVIEW_UID).findOne({ where: { id, actor: { documentId: actor.documentId }, status: "READY" } });
  if (!stored) return refuseImportPreviewWrite();
  const data = { status: "COMMITTED", committedAt: new Date(), updatedAt: new Date(), commitSummary: summary };
  const cap: CommitCapability = { host, id, data, trx: (await host.db.transaction()).get(), consumed: false, related: false, active: true };
  try {
    const row = await committing.run(cap, () => host.db.query(LMS_IMPORT_PREVIEW_UID).update({ where: { id }, data }));
    if (!cap.consumed) return refuseImportPreviewWrite();
    return row;
  } finally { cap.active = false; }
}
async function commitCapability(host: Core.Strapi) {
  const cap = committing.getStore();
  if (!cap?.active || cap.host !== host || !await isWithinTransaction(host, cap.trx)) return null;
  return cap;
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
    }, beforeUpdate: async event => {
      const cap = await commitCapability(host);
      if (!cap || cap.consumed || event.params.data !== cap.data || Object.keys(event.params.where ?? {}).length !== 1 || event.params.where?.id !== cap.id) return fail();
      cap.consumed = true;
    }, beforeDelete: fail, beforeCreateMany: fail, beforeUpdateMany: fail, beforeDeleteMany: fail,
  });
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (manager) for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[method];
    manager[method] = async function(uid, id, data, ...rest) {
      if (uid === LMS_IMPORT_PREVIEW_UID) {
        const update = await commitCapability(host);
        if (update) {
          if (method !== "updateRelations" || !update.consumed || update.related || update.id !== id || update.data !== data) return fail();
          update.related = true;
          return original.call(this, uid, id, data, ...rest);
        }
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
