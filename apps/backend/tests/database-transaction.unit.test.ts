import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import knex, { type Knex } from "knex";

import { isWithinTransaction } from "../src/platform/database-transaction";

/* Platform 03-04: a capability bound to a transaction holds in that transaction and its savepoints, and nowhere else. */

const hostIn = (current: Knex.Transaction | null) => ({ db: {
  inTransaction: () => current !== null, transaction: async () => ({ get: () => current }),
} }) as unknown as Core.Strapi;

test("only the bound transaction and its open savepoints match", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "database-transaction-"));
  const database = knex({ client: "better-sqlite3", connection: { filename: path.join(directory, "data.db") }, useNullAsDefault: true, pool: { min: 0, max: 2 } });
  try {
    const bound = await database.transaction();
    const savepoint = await bound.transaction();
    const deeper = await savepoint.transaction();
    const other = await database.transaction();
    for (const current of [bound, savepoint, deeper]) assert.equal(await isWithinTransaction(hostIn(current), bound), true);
    assert.equal(await isWithinTransaction(hostIn(other), bound), false, "ANOTHER_TRANSACTION_MATCHED");
    assert.equal(await isWithinTransaction(hostIn(null), bound), false, "NO_TRANSACTION_MATCHED");
    await deeper.commit();
    await savepoint.commit();
    await bound.commit();
    await other.commit();
    // The pool hands the same connections out again: a later transaction must not inherit a finished one's authority.
    const later = [await database.transaction(), await database.transaction()];
    for (const current of later) assert.equal(await isWithinTransaction(hostIn(current), bound), false, "A_LATER_TRANSACTION_MATCHED");
    for (const current of later) await current.rollback();
  } finally {
    await database.destroy();
    await rm(directory, { recursive: true, force: true });
  }
});
