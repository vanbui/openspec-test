import assert from "node:assert/strict";
import test from "node:test";
import knex, { type Knex } from "knex";
import type { Core } from "@strapi/strapi";
import { JOB_INTEGER_MAX, JOB_UID, scopedJobDedupeKey } from "../src/platform/jobs/contracts";
import { createJobTransitions, type JobAuthority, retryDelayMs } from "../src/platform/jobs/transitions";

test("retry uses full jitter from zero through the approved one-hour cap", () => {
  assert.equal(retryDelayMs(1, () => 0), 0);
  assert.equal(retryDelayMs(1, () => 0.5), 500);
  assert.equal(retryDelayMs(2, () => 1), 2000);
  assert.equal(retryDelayMs(12, () => 1), 2_048_000);
  assert.equal(retryDelayMs(13, () => 1), 3_600_000);
  assert.equal(retryDelayMs(100, () => 1), 3_600_000);
});

const instant = "2026-01-01T00:00:00.000Z";
const authority: JobAuthority = { id: 1, generation: 2, leaseOwner: "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c" };
function fixture(overrides: Record<string, unknown> = {}) {
  return { ...authority, application: "iam", type: "sample", dedupeKey: "one", payload: {}, payloadVersion: 1,
    scopedDedupeKey: scopedJobDedupeKey("iam", "sample", "one"), status: "processing", attempts: 1, maxAttempts: 10,
    nextAttemptAt: instant, leaseExpiresAt: "2026-01-01T00:01:00.000Z", completedAt: null, ...overrides };
}
type Statement = { sql: string; bindings: readonly unknown[]; method: string };
/** SQL compiler with injected execution/time only; these tests do not prove database atomicity. */
function harness(responses: unknown[], options: { random?: () => number; dialect?: "postgres" | "sqlite" } = {}) {
  const connection = knex({ client: options.dialect === "sqlite" ? "better-sqlite3" : "pg", useNullAsDefault: true });
  const statements: Statement[] = [];
  Object.assign(connection.client, { runner: (builder: { toSQL: () => Statement }) => ({ run: async () => {
    const compiled = builder.toSQL(); statements.push(compiled);
    if (!responses.length) throw new Error("Unexpected statement");
    const response = responses.shift();
    if (response instanceof Error) throw response;
    return typeof response === "function" ? response(compiled) : response;
  } }) });
  let transactions = 0;
  Object.defineProperty(connection, "transaction", { value: async (work: (trx: Knex) => Promise<unknown>) => { transactions++; return work(connection); } });
  const fields = ["id", "application", "type", "dedupeKey", "scopedDedupeKey", "payload", "payloadVersion", "status", "attempts",
    "maxAttempts", "generation", "nextAttemptAt", "leaseOwner", "leaseExpiresAt", "completedAt", "lastErrorCode", "userDocumentId", "documentId"];
  const metadata = { tableName: "test_jobs", attributes: {
    ...Object.fromEntries(fields.map((field) => [field, { columnName: `j_${field}` }])),
    idamboxUser: { type: "relation", joinTable: { name: "job_people", joinColumn: { name: "job", referencedColumn: "j_id" },
      inverseJoinColumn: { name: "person", referencedColumn: "person_id" } } },
  } };
  const host = { db: { connection, dialect: { client: options.dialect ?? "postgres" }, inTransaction: () => false,
    metadata: { get: (uid: string) => uid === JOB_UID ? metadata : { tableName: "people", attributes: {
      id: { columnName: "person_id" }, documentId: { columnName: "person_document" },
    } } } } } as unknown as Pick<Core.Strapi, "db">;
  let clock = Date.parse(instant);
  const store = createJobTransitions(host, { random: options.random ?? (() => 1), now: (trx, offset) => trx.raw("?", [clock + offset]) });
  return { ...store, statements, host, connection, remaining: () => responses.length, transactions: () => transactions, advance: (ms: number) => { clock += ms; } };
}

const operations = ["renew", "complete", "retry", "cancel"] as const;
function invoke(h: ReturnType<typeof harness>, operation: typeof operations[number], owned = authority) {
  return operation === "retry" ? h.retry(owned, "REMOTE_TIMEOUT") : h[operation](owned);
}
for (const operation of operations) {
  test(`${operation} returns lost authority when the final fresh-time fence rejects`, async () => {
    const h = harness([fixture(), 0]);
    assert.deepEqual(await invoke(h, operation), { status: "lost-authority" });
    const sql = h.statements[1].sql;
    for (const field of ["id", "generation", "status", "leaseOwner"]) assert.match(sql, new RegExp(`"j_${field}" = \\?`));
    assert.match(sql, /"j_leaseExpiresAt" > \?/);
    assert.ok(h.statements[1].bindings.includes(authority.leaseOwner));
    assert.ok(h.statements[1].bindings.includes("processing"));
  });
  test(`${operation} evaluates time after waiting for the row lock`, async () => {
    const h = harness([() => { h.advance(120_000); return fixture(); }, 0]);
    assert.deepEqual(await invoke(h, operation), { status: "lost-authority" });
    assert.match(h.statements[0].sql, /for update/);
    assert.equal(h.statements[1].bindings.at(-1), Date.parse(instant) + 120_000);
  });
  for (const [label, patch] of [
    ["old generation", { generation: 3 }],
    ["wrong owner", { leaseOwner: "3b7feb14-25c0-4db1-bb6b-cfda9bf5891c" }],
    ["pending", { status: "pending", leaseOwner: null, leaseExpiresAt: null }],
    ["completed", { status: "completed", leaseOwner: null, leaseExpiresAt: null, completedAt: instant }],
    ["cancelled", { status: "cancelled", leaseOwner: null, leaseExpiresAt: null, completedAt: instant }],
    ["dead-letter", { status: "dead-letter", leaseOwner: null, leaseExpiresAt: null, completedAt: instant, attempts: 10 }],
  ] as const) {
    test(`${operation} refuses ${label} without a mutation`, async () => {
      const h = harness([fixture(patch)]);
      assert.deepEqual(await invoke(h, operation), { status: "lost-authority" });
      assert.equal(h.remaining(), 0);
      assert.equal(h.statements.length, 1);
    });
  }
  test(`${operation} refuses missing job`, async () => {
    const h = harness([undefined]);
    assert.deepEqual(await invoke(h, operation), { status: "lost-authority" });
  });
}
for (const operation of ["complete", "cancel"] as const) {
  test(`${operation} clears both leases and records terminal time without changing attempts/generation`, async () => {
    const h = harness([fixture(), 1]);
    assert.deepEqual(await invoke(h, operation), { status: operation === "complete" ? "completed" : "cancelled" });
    const sql = h.statements[1].sql;
    assert.match(sql, /"j_completedAt" = \?/);
    assert.match(sql, /"j_leaseOwner" = \?/);
    assert.match(sql, /"j_leaseExpiresAt" = \?/);
    assert.doesNotMatch(sql, /set[^]*"j_attempts" =/);
    assert.doesNotMatch(sql.split(" where ")[0], /"j_generation" =/);
    assert.equal(h.statements[1].bindings.filter((v) => v === null).length, 3);
  });
}
test("renew preserves attempts and sets a bounded lease", async () => {
  const h = harness([fixture(), 1]);
  assert.deepEqual(await h.renew(authority, 600_000), { status: "renewed" });
  assert.equal(h.statements[1].bindings[0], Date.parse(instant) + 600_000);
  assert.doesNotMatch(h.statements[1].sql.split(" where ")[0], /attempts|generation|completedAt/);
});
test("retry clears ownership and terminal time, retaining attempts and sanitized error code", async () => {
  const h = harness([fixture({ attempts: 13, maxAttempts: 100 }), 1]);
  assert.deepEqual(await h.retry(authority, "REMOTE_TIMEOUT"), { status: "pending" });
  const write = h.statements[1];
  assert.ok(write.bindings.includes(3_600_000));
  assert.ok(write.bindings.includes("REMOTE_TIMEOUT"));
  assert.equal(write.bindings.filter((v) => v === null).length, 3);
  assert.doesNotMatch(write.sql.split(" where ")[0], /attempts|generation/);
});
test("final failed attempt persists dead-letter without drawing randomness or scheduling retry", async () => {
  const h = harness([fixture({ attempts: 10 }), 1], { random: () => { throw new Error("Randomness must not be drawn"); } });
  assert.deepEqual(await h.retry(authority, "REMOTE_TIMEOUT"), { status: "dead-letter" });
  assert.ok(h.statements[1].bindings.includes("dead-letter"));
  assert.doesNotMatch(h.statements[1].sql, /nextAttemptAt/);
});
for (const dialect of ["sqlite", "postgres"] as const) {
  test(`${dialect} decodes raw JSON text before validating stored state`, async () => {
    const h = harness(dialect === "sqlite" ? [0, fixture({ payload: '{"safe":true}' }), 1] : [fixture({ payload: '{"safe":true}' }), 1], { dialect });
    assert.deepEqual(await h.complete(authority), { status: "completed" });
  });
}
for (const patch of [{ generation: JOB_INTEGER_MAX + 1 }, { attempts: JOB_INTEGER_MAX }, { payload: "invalid JSON" }]) {
  test(`corrupt stored bounds or payload fail closed ${Object.keys(patch)[0]}`, async () => {
    const h = harness([fixture(patch)]);
    await assert.rejects(h.complete(authority), /^Error: JOB_INVALID_RECORD$/);
    assert.equal(h.statements.length, 1);
  });
}
for (const lease of [0, 999, 600_001, 1.5, Infinity]) {
  test(`renew refuses invalid lease ${lease}`, () => {
    const h = harness([]);
    assert.throws(() => h.renew(authority, lease), /JOB_LEASE_INVALID/);
    assert.equal(h.transactions(), 0);
  });
}
for (const code of ["", "remote failure", "ERROR\nPRIVATE", "ERROR\n", "ERROR\r\n", "https://private", "A".repeat(121)]) {
  test(`retry refuses error text fixture ${code.length}`, () => {
    const h = harness([]);
    assert.throws(() => h.retry(authority, code), /^Error: JOB_ERROR_CODE_INVALID$/);
    assert.equal(h.transactions(), 0);
  });
}
for (const attempts of [0, 101, 1.5, Infinity, Number.MAX_SAFE_INTEGER]) {
  test(`retry arithmetic refuses invalid attempts ${attempts}`, () => {
    assert.throws(() => retryDelayMs(attempts), /JOB_ATTEMPTS_INVALID/);
  });
}
for (const random of [-1, 1.01, NaN, Infinity]) {
  test(`retry refuses invalid random sample ${random}`, () => {
    assert.throws(() => retryDelayMs(1, () => random), /JOB_RANDOM_INVALID/);
  });
}
for (const operation of operations) {
  test(`${operation} refuses authority overflow before any transaction`, async () => {
    const h = harness([]);
    await assert.rejects(invoke(h, operation, { ...authority, generation: JOB_INTEGER_MAX + 1 }), /JOB_AUTHORITY_INVALID/);
    assert.equal(h.transactions(), 0);
  });
}
test("SQLite reserves writes before reads and retries the whole transaction", async () => {
  const busy = Object.assign(new Error("private-fixture"), { code: "SQLITE_BUSY" });
  const h = harness([busy, 0, fixture(), 1], { dialect: "sqlite" });
  assert.deepEqual(await h.complete(authority), { status: "completed" });
  assert.equal(h.transactions(), 2);
  assert.match(h.statements[1].sql, /^update .*where 1 = 0$/);
});
test("SQLite retry exhaustion returns a safe error", async () => {
  const busy = Object.assign(new Error("private-fixture"), { code: "SQLITE_LOCKED" });
  const h = harness(Array(5).fill(busy), { dialect: "sqlite" });
  await assert.rejects(h.complete(authority), /^Error: JOB_DATABASE_OPERATION_FAILED$/);
  assert.equal(h.transactions(), 5);
});
test("ambient transactions require explicit user-first coordination", async () => {
  const h = harness([fixture(), 1]); h.host.db.inTransaction = () => true;
  await assert.rejects(h.complete(authority), /JOB_TRANSITION_SEPARATE_TRANSACTION_REQUIRED/);
  assert.deepEqual(await h.complete(authority, h.connection as unknown as Knex.Transaction), { status: "completed" });
  assert.equal(h.transactions(), 0);
});
test("driver errors never expose SQL bindings", async () => {
  const h = harness([new Error("private-fixture")]);
  await assert.rejects(h.cancel(authority), /^Error: JOB_DATABASE_OPERATION_FAILED$/);
});
test("caller mutation during a lock wait cannot replace snapshotted authority", async () => {
  const owned = { ...authority };
  const h = harness([() => { owned.generation = 999; return fixture(); }, 1]);
  assert.deepEqual(await h.complete(owned), { status: "completed" });
  assert.ok(!h.statements[1].bindings.includes(999));
});

for (const operation of operations) {
  test(`${operation} rejects malformed authority at the input boundary`, async () => {
    const h = harness([]);
    await assert.rejects(invoke(h, operation, { ...authority, leaseOwner: `${authority.leaseOwner}\n` }), /^Error: JOB_AUTHORITY_INVALID$/);
    await assert.rejects(invoke(h, operation, null as unknown as JobAuthority), /^Error: JOB_AUTHORITY_INVALID$/);
    assert.equal(h.transactions(), 0);
  });
}
