import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";

/**
 * Strapi's raw create, update and delete write relations inside a transaction they pass only as an option, never as
 * the ambient one. A guard that queries there takes a second connection: SQLite has one, so the write waits for the
 * pool timeout and fails, and PostgreSQL reads outside the write it is checking. This makes that open transaction
 * ambient for the relation write and every guard around it. The framework still owns the transaction, so leaving here
 * neither commits nor rolls it back. It is never a capability's transaction, so it grants no guard's trusted scope.
 *
 * Register it after every relation guard: the last wrapper runs first.
 */
export function registerRelationTransaction(host: Core.Strapi): void {
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (!manager) return;
  for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[method];
    manager[method] = async function (...args) {
      // (uid, id, data, options), except deleteRelations, which takes no data.
      const options = args[method === "deleteRelations" ? 2 : 3] as { transaction?: Knex.Transaction } | undefined;
      const trx = options?.transaction;
      if (!trx || host.db.inTransaction()) return original.apply(this, args);
      const borrowed = new Proxy(trx, {
        get: (target, key) => key === "commit" || key === "rollback" ? async () => undefined : Reflect.get(target, key),
      });
      const db = Object.create(host.db, { connection: { value: { transaction: async () => borrowed } } }) as Core.Strapi["db"];
      // Strapi's own method, not host.db.transaction: a replacement bound to the real db would ignore the borrowed
      // transaction and ask for the second connection this wrapper exists to avoid.
      const { transaction } = Object.getPrototypeOf(host.db) as Pick<Core.Strapi["db"], "transaction">;
      return transaction.call(db, () => original.apply(this, args));
    };
  }
}
