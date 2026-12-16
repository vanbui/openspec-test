import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import knex, { type Knex } from "knex";
import { createPublicLimiter, type LimiterHost } from "../src/lms/public/limiter";
import { createDisposableDatabase, postgresGateConfigured } from "./helpers/lms-disposable-database";
import { repositoryDir } from "./helpers/lms-endpoint-runtime";

/* Platform D-12: on PostgreSQL, claims on one bucket take turns and claims on different buckets don't wait at all. */

const skip = postgresGateConfigured() ? false : "Disposable PostgreSQL gate is not configured";
const request = (ip: string) => ({ req: { socket: { remoteAddress: ip } }, get: () => "", set: () => {} });

async function database(run: (db: Knex, host: LimiterHost) => Promise<void>) {
  const disposable = await createDisposableDatabase(path.join(repositoryDir, "apps/backend"), "public_limiter_pg");
  const env = disposable.environment;
  const db = knex({ client: "pg", searchPath: [env.DATABASE_SCHEMA], pool: { min: 0, max: 10 }, connection: {
    host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), database: env.DATABASE_NAME, user: env.DATABASE_USERNAME, password: env.DATABASE_PASSWORD,
  } });
  try {
    await db.schema.createTable("buckets", (table) => {
      table.increments("id");
      table.string("bucket_key").notNullable();
      table.integer("count").notNullable();
      table.timestamp("window_start", { precision: 6 }).notNullable();
      table.timestamp("expires_at", { precision: 6 }).notNullable();
    });
    await run(db, { db: {
      connection: db, dialect: { client: "postgres" }, getSchemaName: () => env.DATABASE_SCHEMA, getConnection: (table: string) => db(table),
      metadata: { get: () => ({ tableName: "buckets", attributes: {
        id: { columnName: "id" }, bucketKey: { columnName: "bucket_key" }, count: { columnName: "count" },
        windowStart: { columnName: "window_start" }, expiresAt: { columnName: "expires_at" },
      } }) },
    } } as unknown as LimiterHost);
  } finally {
    await db.destroy();
    await disposable.cleanup();
  }
}

test("80 simultaneous reads from one address admit exactly 60, with and without the unique key", { skip }, () => database(async (db, host) => {
  for (const unique of [false, true]) {
    await db("buckets").delete();
    if (unique) await db.schema.alterTable("buckets", (table) => table.unique(["bucket_key"]));
    const limiter = createPublicLimiter(host, { secret: "public-test-secret", now: () => Date.parse("2026-01-01T00:00:00Z") });
    const outcomes = await Promise.allSettled(Array.from({ length: 80 }, () => limiter.claimRead(request("192.0.2.10"))));
    const refused = outcomes.filter((outcome): outcome is PromiseRejectedResult => outcome.status === "rejected");
    assert.equal(outcomes.length - refused.length, 60);
    for (const { reason } of refused) assert.equal((reason as { status?: number }).status, 429);
    const rows = await db("buckets");
    assert.deepEqual(rows.map((row) => row.count), [60]);
  }
}));

test("an open claim holds up its own address and nobody else's", { skip }, () => database(async (db, host) => {
  const limiter = createPublicLimiter(host, { secret: "public-test-secret", now: () => Date.parse("2026-01-01T00:00:00Z") });
  // An expired row, so each claim's cleanup has something to fight over.
  await db("buckets").insert({ bucket_key: "f".repeat(64), count: 1, window_start: "2025-12-01T00:00:00Z", expires_at: "2025-12-01T00:01:00Z" });
  await limiter.claimRead(request("192.0.2.10"));
  await db("buckets").insert({ bucket_key: "e".repeat(64), count: 1, window_start: "2025-12-01T00:00:00Z", expires_at: "2025-12-01T00:01:00Z" });
  const open = await db.transaction();
  try {
    // What a slow claim from the first address holds: its counter row, and an expired row it is removing.
    await open("buckets").where({ count: 1 }).whereNot({ bucket_key: "e".repeat(64) }).increment("count", 1);
    await open("buckets").where({ bucket_key: "e".repeat(64) }).delete();
    const waited = (claim: Promise<unknown>) => Promise.race([claim.then(() => "admitted"), new Promise((resolve) => setTimeout(resolve, 1_500, "waiting"))]);
    assert.equal(await waited(limiter.claimRead(request("192.0.2.11"))), "admitted");
    const same = limiter.claimRead(request("192.0.2.10"));
    assert.equal(await waited(same), "waiting");
    await open.commit();
    await same;
  } finally {
    if (!open.isCompleted()) await open.rollback();
  }
  assert.deepEqual((await db("buckets").orderBy("count")).map((row) => row.count), [1, 3]);
}));
