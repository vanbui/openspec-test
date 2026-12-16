import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";

/** The connection a transaction runs on. Knex gives each transaction a client that always answers with that connection. */
async function connectionOf(trx: Knex.Transaction): Promise<unknown> {
  return (trx as { client?: { acquireConnection?: () => Promise<unknown> } }).client?.acquireConnection?.();
}

/**
 * True when the code runs in `trx` or in a savepoint of it. Strapi runs every Document Service write in a savepoint, whose
 * transaction object differs from the one a capability was bound to. A savepoint shares its transaction's connection, and an
 * open transaction has that connection to itself, so a second, independent transaction never matches.
 */
export async function isWithinTransaction(host: Core.Strapi, trx: Knex.Transaction): Promise<boolean> {
  if (!host.db.inTransaction()) return false;
  const current = (await host.db.transaction()).get() as Knex.Transaction;
  if (current === trx) return true;
  if (trx.isCompleted?.() !== false) return false;
  const connection = await connectionOf(trx);
  return connection !== undefined && connection === await connectionOf(current);
}
