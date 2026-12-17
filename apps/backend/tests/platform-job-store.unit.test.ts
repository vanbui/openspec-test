import assert from "node:assert/strict";
import test from "node:test";
import knex, { type Knex } from "knex";
import type { Core } from "@strapi/strapi";
import { createJobStore, jobDatabaseNow, type EnqueueJob, type StoredJob } from "../src/platform/jobs/store";
import { JOB_INTEGER_MAX, JOB_UID, scopedJobDedupeKey } from "../src/platform/jobs/contracts";
import { parseJobPayload, validateJobPayload } from "../src/platform/jobs/payload";

const instant = "2026-01-01T00:00:00.000Z";
const input: EnqueueJob = { application: "iam", type: "sample", dedupeKey: "one", payload: {}, payloadVersion: 1, nextAttemptAt: instant };
function fixture(overrides: Record<string, unknown> = {}): StoredJob {
  return { ...input, id: 1, scopedDedupeKey: scopedJobDedupeKey("iam", "sample", "one"), status: "pending",
    attempts: 0, maxAttempts: 10, generation: 1, nextAttemptAt: instant, userDocumentId: null, ...overrides } as StoredJob;
}

type Statement = { sql: string; bindings: readonly unknown[]; method: string };
/** SQL compiler with injected execution/time only; these tests do not prove database atomicity. */
function harness(responses: unknown[], options: { enabled?: (application: "iam" | "lms" | "csrm") => boolean; dialect?: "postgres" | "sqlite" } = {}) {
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
  const store = createJobStore(host, { enabled: options.enabled ?? (() => true), now: (trx, offset) => trx.raw("?", [Date.parse(instant) + offset]) });
  return { ...store, statements, host, connection, remaining: () => responses.length, transactions: () => transactions };
}

test("payload accepts exactly 65536 UTF-8 JSON bytes and returns a snapshot", () => {
  assert.equal(validateJobPayload("é".repeat(32767), 1), "é".repeat(32767));
  assert.throws(() => validateJobPayload("é".repeat(32768), 1), /^Error: JOB_PAYLOAD_INVALID$/);
  const original = { nested: { value: 1 } };
  const copied = validateJobPayload(original, 1);
  original.nested.value = 2;
  assert.deepEqual(copied, { nested: { value: 1 } });
});
for (const version of [0, 2, NaN, Infinity, 1.5]) {
  test(`payload refuses unsupported version ${version} without echo`, () => {
    assert.throws(() => validateJobPayload({ secret: "private-fixture" }, version), /^Error: JOB_PAYLOAD_VERSION_UNSUPPORTED$/);
  });
}
for (const value of [undefined, NaN, Infinity, new Date(), { n: undefined }, [undefined], Array(1), BigInt(1), () => "private-fixture"]) {
  test(`non-JSON payload ${typeof value} is refused safely`, () => {
    assert.throws(() => validateJobPayload(value, 1), /^Error: JOB_PAYLOAD_INVALID$/);
  });
}
test("cyclic payload and handler schema failures have closed errors", () => {
  const circular: { self?: unknown } = {}; circular.self = circular;
  assert.throws(() => validateJobPayload(circular, 1), /^Error: JOB_PAYLOAD_INVALID$/);
  assert.throws(() => parseJobPayload({}, 1, () => { throw new Error("private-fixture"); }), /^Error: JOB_PAYLOAD_SCHEMA_INVALID$/);
  assert.equal(parseJobPayload({ value: 7 }, 1, (value) => (value as { value: number }).value), 7);
});
test("enqueue uses scoped unique conflict handling and returns durable identity", async () => {
  const h = harness([[{ j_id: 1 }], fixture()]);
  assert.equal((await h.enqueue(input)).id, 1);
  assert.match(h.statements[0].sql, /on conflict \("j_scopedDedupeKey"\) do nothing/);
  assert.ok(h.statements[0].bindings.includes(scopedJobDedupeKey("iam", "sample", "one")));
  assert.equal(h.remaining(), 0);
});
for (const status of ["completed", "cancelled", "dead-letter"] as const) {
  test(`identical enqueue preserves ${status} history`, async () => {
    const old = fixture({ status, attempts: 10, completedAt: instant, generation: 8 });
    const h = harness([[], old]);
    assert.deepEqual(await h.enqueue({ ...input, payload: { newer: true } }), old);
    assert.equal(h.statements.filter((statement) => statement.method === "update").length, 0);
  });
}
test("different raw tuple with the requested digest refuses before reuse", async () => {
  const h = harness([[], fixture({ application: "lms" })]);
  await assert.rejects(h.enqueue(input), /^Error: JOB_DEDUPE_COLLISION$/);
});
test("new job binds its stable user key in the same transaction", async () => {
  const h = harness([[{ j_id: 1 }], fixture({ userDocumentId: "user-one" }), [{ person_id: 3 }], [1]]);
  await h.enqueue({ ...input, userDocumentId: "user-one" });
  assert.match(h.statements[3].sql, /insert into "job_people"/);
  assert.deepEqual(h.statements[3].bindings, [1, 3]);
  assert.equal(h.transactions(), 1);
});
test("missing or ambiguous user binding is refused", async () => {
  for (const users of [[], [{ person_id: 1 }, { person_id: 2 }]]) {
    const h = harness([[{ j_id: 1 }], fixture({ userDocumentId: "missing" }), users]);
    await assert.rejects(h.enqueue({ ...input, userDocumentId: "missing" }), /JOB_DATABASE_USER_MISMATCH/);
  }
});
for (const maxAttempts of [0, 101, 1.5, Number.MAX_SAFE_INTEGER]) {
  test(`invalid attempt maximum ${maxAttempts} fails before database work`, async () => {
    const h = harness([]);
    await assert.rejects(h.enqueue({ ...input, maxAttempts }), /JOB_INVALID_RECORD/);
    assert.equal(h.transactions(), 0);
  });
}
test("empty queue returns no authority", async () => {
  const h = harness([undefined]);
  assert.equal(await h.claim(), null);
  assert.match(h.statements[0].sql, /order by "j_nextAttemptAt" asc, "j_id" asc/);
  assert.match(h.statements[0].sql, /"j_nextAttemptAt" <=/);
  assert.match(h.statements[0].sql, /"j_leaseExpiresAt" <=/);
});
test("candidate alone grants nothing when conditional update loses", async () => {
  const h = harness([fixture(), 0]);
  assert.equal(await h.claim(), null);
  const sql = h.statements[1].sql;
  assert.match(sql, /"j_generation" = \?/);
  assert.match(sql, /"j_attempts" < "j_maxAttempts"/);
  assert.match(sql, /"j_generation" < \?/);
  assert.match(sql, /"j_nextAttemptAt" <=/);
  assert.match(sql, /"j_application" in/);
});
test("successful claim reads updated authority rather than hint attempts", async () => {
  let owner = "";
  const h = harness([fixture(), (statement: Statement) => {
    owner = statement.bindings.find((value) => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value)) as string;
    return 1;
  }, () => fixture({ status: "processing", generation: 2, attempts: 1, leaseOwner: owner, leaseExpiresAt: instant })]);
  const result = await h.claim();
  assert.equal(result?.status, "claimed");
  if (result?.status === "claimed") { assert.equal(result.job.generation, 2); assert.equal(result.job.attempts, 1); }
  assert.match(h.statements[1].sql, /"j_generation" = "j_generation" \+ 1/);
  assert.match(h.statements[1].sql, /"j_attempts" = "j_attempts" \+ 1/);
});
test("owning application disabled after candidate read never reaches mutation", async () => {
  let enabled = true;
  const h = harness([() => { enabled = false; return fixture(); }], { enabled: () => enabled });
  assert.equal(await h.claim(), null);
  assert.equal(h.statements.length, 1);
});
test("enabled applications are recomputed for the conditional update", async () => {
  let calls = 0;
  const h = harness([fixture(), 0], { enabled: (app) => { calls++; return app === "iam" || calls < 5; } });
  await h.claim();
  assert.ok(!h.statements[1].bindings.includes("lms"));
  assert.ok(!h.statements[1].bindings.includes("csrm"));
});
test("generation overflow refuses before increment", async () => {
  const h = harness([fixture({ generation: JOB_INTEGER_MAX })]);
  await assert.rejects(h.claim(), /JOB_GENERATION_OVERFLOW/);
  assert.equal(h.statements.length, 1);
});
test("expired final attempt persists explicit exhaustion without increment", async () => {
  const h = harness([fixture({ status: "processing", attempts: 10, leaseOwner: "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c", leaseExpiresAt: instant }), 1]);
  assert.deepEqual(await h.claim(), { status: "exhausted", id: 1 });
  assert.ok(h.statements[1].bindings.includes("dead-letter"));
  assert.match(h.statements[1].sql, /"j_attempts" >= "j_maxAttempts"/);
  assert.doesNotMatch(h.statements[1].sql, /\+ 1/);
});
test("SQLite reserves its write transaction before any deciding read", async () => {
  const h = harness([0, undefined], { dialect: "sqlite" });
  assert.equal(await h.claim(), null);
  assert.match(h.statements[0].sql, /^update .*where 1 = 0$/);
});
test("SQLite busy retries the whole transaction", async () => {
  const busy = Object.assign(new Error("busy"), { code: "SQLITE_BUSY" });
  const h = harness([busy, 0, undefined], { dialect: "sqlite" });
  assert.equal(await h.claim(), null);
  assert.equal(h.transactions(), 2);
});
test("claims refuse an ambient Strapi transaction", async () => {
  const h = harness([]); h.host.db.inTransaction = () => true;
  await assert.rejects(h.claim(), /JOB_STORE_SEPARATE_TRANSACTION_REQUIRED/);
});
for (const lease of [0, 999, 600001, 1.5, Infinity]) {
  test(`invalid lease ${lease} fails before database work`, async () => {
    const h = harness([]); await assert.rejects(h.claim(lease), /JOB_LEASE_INVALID/); assert.equal(h.transactions(), 0);
  });
}
test("production PostgreSQL time uses fresh clock_timestamp and process zone", () => {
  const h = harness([]);
  const sql = jobDatabaseNow(h.host, h.connection as unknown as Knex.Transaction, 1000).toSQL();
  assert.match(sql.sql, /clock_timestamp\(\)/);
  assert.doesNotMatch(sql.sql, /\bnow\(\)/);
  assert.equal(sql.bindings[0], 1000);
});

test("scoped tuple encoding preserves byte lengths, delimiters, case and application/type scope", () => {
  assert.equal(scopedJobDedupeKey("iam", "keycloak-sync", "u1"), "bd21f2303d5cf574ff7fc9c57e4966a5bf03548fa615fc903ac95d7d95ca9c4b");
  assert.equal(scopedJobDedupeKey("iam", "é", "🔒"), "a9ed88f92061a63546ea7f65af44fb8a71a27ef41a9a8e0919473b7dfcec76d2");
  assert.notEqual(scopedJobDedupeKey("iam", "a:b", "c"), scopedJobDedupeKey("iam", "a", "b:c"));
  assert.notEqual(scopedJobDedupeKey("iam", "sample", "one"), scopedJobDedupeKey("lms", "sample", "one"));
  assert.notEqual(scopedJobDedupeKey("iam", "sample", "one"), scopedJobDedupeKey("iam", "Sample", "one"));
});
test("enqueue may participate in an explicitly supplied domain transaction", async () => {
  const h = harness([[{ j_id: 1 }], fixture()]); h.host.db.inTransaction = () => true;
  await h.enqueue(input, h.connection as unknown as Knex.Transaction);
  assert.equal(h.transactions(), 0);
  assert.equal(h.remaining(), 0);
});
test("zone-less UTC due input is persisted as the declared UTC instant", async () => {
  const h = harness([[{ j_id: 1 }], fixture()], { dialect: "sqlite" });
  await h.enqueue({ ...input, nextAttemptAt: "2026-01-01 00:00:00" }, h.connection as unknown as Knex.Transaction);
  assert.ok(h.statements[0].bindings.includes(Date.parse(instant)));
});
test("enqueue ignores unrelated runtime properties rather than allowing identity/state replacement", async () => {
  const h = harness([[{ j_id: 1 }], fixture()]);
  await h.enqueue({ ...input, status: "completed", attempts: 99, scopedDedupeKey: "forged" } as EnqueueJob);
  assert.ok(h.statements[0].bindings.includes("pending"));
  assert.ok(!h.statements[0].bindings.includes("completed"));
  assert.ok(!h.statements[0].bindings.includes("forged"));
});
test("unknown stored payload version is refused before consuming an attempt", async () => {
  const h = harness([fixture({ payloadVersion: 2 })]);
  await assert.rejects(h.claim(), /^Error: JOB_PAYLOAD_VERSION_UNSUPPORTED$/);
  assert.equal(h.statements.length, 1);
});
test("SQLite production time is an epoch-millisecond SQL expression", () => {
  const h = harness([], { dialect: "sqlite" });
  const sql = jobDatabaseNow(h.host, h.connection as unknown as Knex.Transaction).toSQL();
  assert.match(sql.sql, /julianday\('now'\)/);
  assert.match(sql.sql, /as integer/);
});

test("database errors cannot expose SQL payload bindings", async () => {
  const h = harness([new Error("insert failed with private-fixture payload")]);
  await assert.rejects(h.enqueue(input), /^Error: JOB_DATABASE_OPERATION_FAILED$/);
  const coordinated = harness([new Error("insert failed with private-fixture payload")]);
  await assert.rejects(coordinated.enqueue(input, coordinated.connection as unknown as Knex.Transaction), /^Error: JOB_DATABASE_OPERATION_FAILED$/);
});
test("SQLite retries remain bounded and final driver errors stay private", async () => {
  const busy = Object.assign(new Error("private-fixture"), { code: "SQLITE_BUSY" });
  const h = harness(Array(5).fill(busy), { dialect: "sqlite" });
  await assert.rejects(h.claim(), /^Error: JOB_DATABASE_OPERATION_FAILED$/);
  assert.equal(h.transactions(), 5);
});

test("a claim scope is part of the candidate read", async () => {
  const only = harness([undefined]);
  assert.equal(await only.claim(60_000, { only: ["first", "second"] }), null);
  assert.match(only.statements[0].sql, /"j_type" in \(\?, \?\)/);
  const except = harness([undefined]);
  assert.equal(await except.claim(60_000, { except: ["first"] }), null);
  assert.match(except.statements[0].sql, /"j_type" not in \(\?\)/);
  const unscoped = harness([undefined]);
  assert.equal(await unscoped.claim(60_000, { except: [] }), null);
  assert.doesNotMatch(unscoped.statements[0].sql, /"j_type" (?:not )?in/);
});

test("restart starts only a finished job again, as a new generation with no attempts", async () => {
  const again = { ...input, payload: { next: true } };
  const restarted = harness([1, (): StoredJob => fixture({ generation: 4, payload: { next: true } })]);
  assert.equal((await restarted.restart(again, restarted.connection as unknown as Knex.Transaction))?.generation, 4);
  const [update] = restarted.statements;
  assert.match(update.sql, /"j_status" in \(\?, \?, \?\)/);
  for (const status of ["completed", "cancelled", "dead-letter"]) assert.ok(update.bindings.includes(status), status);
  assert.ok(update.bindings.includes(JSON.stringify({ next: true })));
  const active = harness([0]);
  assert.equal(await active.restart(again, active.connection as unknown as Knex.Transaction), null);
  assert.equal(active.remaining(), 0);
  const failed = harness([new Error("select 'private payload'")]);
  await assert.rejects(failed.restart(again, failed.connection as unknown as Knex.Transaction), (error: Error) => !/private payload/.test(error.message));
});
