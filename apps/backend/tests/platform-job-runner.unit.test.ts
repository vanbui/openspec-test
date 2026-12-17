import assert from "node:assert/strict";
import test from "node:test";
import { readJobRunnerConfig } from "../src/platform/jobs/config";
import { createJobRegistry, defineJobHandler, productionJobRegistry } from "../src/platform/jobs/registry";
import { keycloakJobEligible } from "../src/iam/keycloak-sync/config";
import knex, { type Knex } from "knex";
import type { Core } from "@strapi/strapi";
import { JOB_UID, scopedJobDedupeKey } from "../src/platform/jobs/contracts";
import { type EnqueueJob, type StoredJob } from "../src/platform/jobs/store";
import { createJobRunner } from "../src/platform/jobs/runner";

test("runner configuration uses the approved defaults and refuses incoherent headroom", () => {
  assert.deepEqual(readJobRunnerConfig({}), { pollMs: 5000, leaseMs: 60000, attemptMs: 30000, maxAttempts: 10 });
  assert.throws(() => readJobRunnerConfig({ IDAMBOX_JOB_LEASE_MS: "30000" }), /^Error: JOB_CONFIG_INVALID$/);
});

test("registry keeps immutable typed handlers and sanitizes schema refusals", async () => {
  const values: number[] = [];
  const handler = defineJobHandler({ application: "lms", type: "fixture", payloadVersion: 1, attemptMs: 1000,
    schema: { parse(value: unknown) {
      if (typeof value !== "object" || value === null || !("value" in value) || typeof value.value !== "number") {
        throw new Error("private-fixture");
      }
      return { value: value.value };
    } }, eligible: () => true, handle: async (payload) => { values.push(payload.value); } });
  const registry = createJobRegistry([handler]);
  assert.equal(registry.resolve("lms", "fixture"), handler);
  assert.equal(registry.resolve("iam", "fixture"), undefined);
  assert.equal(productionJobRegistry.size, 0);
  assert.throws(() => createJobRegistry([handler, handler]), /^Error: JOB_REGISTRY_INVALID$/);
  assert.throws(() => handler.prepare({ private: "private-fixture" }, 1), /^Error: JOB_PAYLOAD_SCHEMA_INVALID$/);
  assert.throws(() => handler.prepare({}, 2), /^Error: JOB_PAYLOAD_VERSION_UNSUPPORTED$/);
  assert.deepEqual(values, []);
  assert.ok(Object.isFrozen(handler));
});

test("a lane claims its own types, and the shared worker claims every other type", () => {
  const handler = (type: string, lane?: string) => defineJobHandler({ application: "iam", type, payloadVersion: 1, lane,
    schema: { parse: (value: unknown) => value }, attemptMs: 1000, eligible: () => true, handle: async () => undefined });
  const registry = createJobRegistry([handler("shared"), handler("first", "quick"), handler("second", "quick"), handler("slow", "other")]);
  assert.deepEqual(registry.claims(), { except: ["first", "second", "slow"] });
  assert.deepEqual(registry.claims("quick"), { only: ["first", "second"] });
  assert.deepEqual(registry.claims("absent"), { only: [] }, "a lane without a type claims nothing");
  for (const lane of ["", "Quick", "1st", "a".repeat(33)]) assert.throws(() => handler("named", lane), /JOB_REGISTRY_INVALID/, lane);
});

test("shared Keycloak eligibility remains off under the existing provisioning gate", () => {
  assert.equal(keycloakJobEligible({ IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_APP_CSRM_ENABLED: "false", IDAMBOX_APP_LMS_ENABLED: "false" }), false);
});

const instant = "2026-01-01T00:00:00.000Z";
const input: EnqueueJob = { application: "iam", type: "sample", dedupeKey: "one", payload: {}, payloadVersion: 1, nextAttemptAt: instant };
function fixture(overrides: Record<string, unknown> = {}): StoredJob {
  return { ...input, id: 1, scopedDedupeKey: scopedJobDedupeKey("iam", "sample", "one"), status: "pending",
    attempts: 0, maxAttempts: 10, generation: 1, nextAttemptAt: instant, userDocumentId: null, ...overrides } as StoredJob;
}

type Statement = { sql: string; bindings: readonly unknown[]; method: string };
/** SQL compiler with injected execution/time only; these tests do not prove database atomicity. */
function harness(responses: unknown[], options: { dialect?: "postgres" | "sqlite" } = {}) {
  const connection = knex({ client: options.dialect === "sqlite" ? "better-sqlite3" : "pg", useNullAsDefault: true });
  const statements: Statement[] = [];
  let claimedOwner = "";
  Object.assign(connection.client, { runner: (builder: { toSQL: () => Statement }) => ({ run: async () => {
    const compiled = builder.toSQL(); statements.push(compiled);
    if (!responses.length) throw new Error("Unexpected statement");
    const response = responses.shift();
    if (response instanceof Error) throw response;
    if (/["`]j_generation["`] = ["`]j_generation["`] \+ 1/.test(compiled.sql)) {
      claimedOwner = String(compiled.bindings.find((value) => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value)));
    }
    const result = typeof response === "function" ? response(compiled) : response;
    return result && typeof result === "object" && "leaseOwner" in result && result.leaseOwner
      ? { ...result, leaseOwner: claimedOwner } : result;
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
  return { statements, host, connection, remaining: () => responses.length, transactions: () => transactions };
}

const owned = () => fixture({ status: "processing", attempts: 1, generation: 2, payload: { value: 7 },
  leaseOwner: "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c", leaseExpiresAt: "2026-01-01T00:01:00.000Z" });
function fixtureRegistry(handle: (value: { value: number }) => Promise<void> = async () => {}, eligible = () => true) {
  return createJobRegistry([defineJobHandler({ application: "iam", type: "sample", payloadVersion: 1, attemptMs: 1000,
    schema: { parse(value: unknown) {
      if (typeof value !== "object" || value === null || !("value" in value) || typeof value.value !== "number") throw new Error("private-fixture");
      return { value: value.value };
    } }, eligible, handle })]);
}
test("validated registered payload reaches injected handler and fenced completion", async () => {
  const calls: number[] = [];
  // Claim, renew and complete each lock/read/update through the real store/transition modules.
  const h = harness([fixture(), 1, owned(), owned(), 1, owned(), 1]);
  const runner = createJobRunner(h.host, readJobRunnerConfig({}), fixtureRegistry(async ({ value }) => { calls.push(value); }), { enabled: () => true });
  assert.deepEqual(await runner.runOne(), { status: "completed" });
  assert.deepEqual(calls, [7]);
  assert.equal(h.remaining(), 0);
  assert.ok(h.statements.some(({ sql }) => /"j_leaseExpiresAt" >/.test(sql)));
});

for (const [key, minimum, maximum] of [
  ["IDAMBOX_JOB_POLL_MS", 100, 60000], ["IDAMBOX_JOB_LEASE_MS", 1000, 600000],
  ["IDAMBOX_JOB_ATTEMPT_MS", 100, 300000], ["IDAMBOX_JOB_MAX_ATTEMPTS", 1, 100],
] as const) {
  test(`${key} accepts only bounded decimal safe integers`, () => {
    for (const value of ["", " ", "1e3", "0x10", "+1000", "1.0", "-1", "1000\n", "NaN", "9007199254740992", String(minimum - 1), String(maximum + 1)]) {
      assert.throws(() => readJobRunnerConfig({ [key]: value }), /^Error: JOB_CONFIG_INVALID$/);
    }
    const base = { IDAMBOX_JOB_ATTEMPT_MS: "100", IDAMBOX_JOB_LEASE_MS: "600000" };
    assert.doesNotThrow(() => readJobRunnerConfig({ ...base, [key]: String(maximum) }));
    assert.doesNotThrow(() => readJobRunnerConfig({ ...base, IDAMBOX_JOB_ATTEMPT_MS: "100", [key]: key === "IDAMBOX_JOB_LEASE_MS" ? "1100" : String(minimum) }));
  });
}
test("lease headroom equality is accepted and a millisecond less is refused", () => {
  assert.equal(readJobRunnerConfig({ IDAMBOX_JOB_LEASE_MS: "37500" }).leaseMs, 37500);
  assert.throws(() => readJobRunnerConfig({ IDAMBOX_JOB_LEASE_MS: "37499" }), /JOB_CONFIG_INVALID/);
  assert.doesNotThrow(() => readJobRunnerConfig({ IDAMBOX_JOB_ATTEMPT_MS: "101", IDAMBOX_JOB_LEASE_MS: "1101" }));
});

test("empty registry and empty queue poll safely, and aborted polls read nothing", async () => {
  const h = harness([undefined]);
  const runner = createJobRunner(h.host, readJobRunnerConfig({}));
  assert.deepEqual(await runner.runOne(), { status: "idle" });
  assert.deepEqual(await runner.runOne(AbortSignal.abort()), { status: "idle" });
  assert.equal(h.remaining(), 0);
});
for (const stage of ["after-claim", "after-renew", "eligibility"] as const) {
  test(`disable at ${stage} restores the reserved attempt through live ownership only`, async () => {
    let enabled = true;
    let checks = 0;
    const h = harness(stage === "after-renew" ? [fixture(), 1, owned(), owned(), 1, { j_id: 1 }, 1] : [fixture(), 1, owned(), { j_id: 1 }, 1]);
    const registry = fixtureRegistry(async () => { assert.fail("disabled handler executed"); }, () => {
      checks++;
      return stage !== "eligibility" && (stage !== "after-renew" || checks < 2);
    });
    const runner = createJobRunner(h.host, readJobRunnerConfig({}), registry, {
      enabled: () => enabled, afterClaim: async () => { if (stage === "after-claim") enabled = false; },
    });
    assert.deepEqual(await runner.runOne(), { status: "deferred" });
    const sql = h.statements.at(-1)?.sql ?? "";
    for (const clause of [/"j_id" =/, /"j_generation" =/, /"j_status" =/, /"j_leaseOwner" =/, /"j_leaseExpiresAt" >/, /"j_attempts" >/, /"j_attempts" - 1/, /clock_timestamp\(\)/]) assert.match(sql, clause);
    assert.equal(h.remaining(), 0);
  });
}
test("disable between candidate read and claim never reserves an attempt", async () => {
  let enabled = true;
  const h = harness([() => { enabled = false; return fixture(); }]);
  const runner = createJobRunner(h.host, readJobRunnerConfig({}), fixtureRegistry(), { enabled: () => enabled });
  assert.deepEqual(await runner.runOne(), { status: "idle" });
  assert.equal(h.statements.length, 1);
});
for (const dialect of ["sqlite", "postgres"] as const) {
  test(`release defers nextAttemptAt by pollMs using fresh time after the ${dialect} lock`, async () => {
    const config = readJobRunnerConfig({ IDAMBOX_JOB_POLL_MS: "1234" });
    let clock = Date.parse(instant);
    const lock = () => { clock += 123; return { j_id: 1 }; };
    const h = harness(dialect === "sqlite"
      ? [0, fixture(), 1, owned(), 0, lock, 1] : [fixture(), 1, owned(), lock, 1], { dialect });
    const runner = createJobRunner(h.host, config, fixtureRegistry(undefined, () => false), {
      now: (trx, offset) => trx.raw("?", [clock + offset]),
    });
    assert.deepEqual(await runner.runOne(), { status: "deferred" });
    const release = h.statements.at(-1)!;
    assert.match(release.sql, /["`]j_nextAttemptAt["`] = \?/);
    assert.ok(release.bindings.includes(Date.parse(instant) + 123 + config.pollMs));
    assert.ok(release.bindings.includes(clock), "lease fence also uses time after the lock");
    assert.equal(h.remaining(), 0);
  });
}
test("compensation losing its generation or lease fence cannot refund a newer claim", async () => {
  const h = harness([fixture(), 1, owned(), { j_id: 1 }, 0]);
  const runner = createJobRunner(h.host, readJobRunnerConfig({}), fixtureRegistry(undefined, () => false));
  assert.deepEqual(await runner.runOne(), { status: "lost-authority" });
  assert.equal(h.remaining(), 0);
});
for (const mode of ["unknown", "owner", "schema", "failure"] as const) {
  test(`${mode} fails closed with a sanitized durable code`, async () => {
    const job = mode === "schema" ? { ...owned(), payload: { private: "private-fixture" } } : owned();
    const h = harness(mode === "failure" ? [fixture(), 1, job, job, 1, job, 1] : [fixture(), 1, job, job, 1]);
    const registry = mode === "unknown" ? productionJobRegistry : mode === "owner" ? createJobRegistry([
      defineJobHandler({ application: "lms", type: "sample", payloadVersion: 1, attemptMs: 1000,
        schema: { parse: () => ({}) }, eligible: () => true, handle: async () => assert.fail("foreign owner dispatched") }),
    ]) : fixtureRegistry(async () => { throw new Error("private-fixture"); });
    const runner = createJobRunner(h.host, readJobRunnerConfig({}), registry);
    assert.deepEqual(await runner.runOne(), { status: "pending" });
    const code = mode === "schema" ? "JOB_PAYLOAD_SCHEMA_INVALID" : mode === "failure" ? "JOB_HANDLER_FAILED" : "JOB_HANDLER_UNKNOWN";
    assert.ok(h.statements.at(-1)?.bindings.includes(code));
    assert.ok(!h.statements.at(-1)?.bindings.includes("private-fixture"));
    assert.equal(h.remaining(), 0);
  });
}
for (const mode of ["version", "oversize"] as const) {
  test(`${mode} storage envelope is refused before claim without private diagnostics`, async () => {
    const h = harness([fixture(mode === "version" ? { payloadVersion: 2 } : { payload: "private-fixture".repeat(10000) })]);
    const runner = createJobRunner(h.host, readJobRunnerConfig({}), fixtureRegistry());
    await assert.rejects(runner.runOne(), mode === "version" ? /^Error: JOB_PAYLOAD_VERSION_UNSUPPORTED$/ : /^Error: JOB_RUNNER_FAILED$/);
    assert.equal(h.statements.length, 1);
  });
}
test("lost renewal prevents dispatch and late settlement cannot complete a superseding generation", async () => {
  const h = harness([fixture(), 1, owned(), owned(), 0]);
  const runner = createJobRunner(h.host, readJobRunnerConfig({}), fixtureRegistry(async () => assert.fail("lost authority dispatched")));
  assert.deepEqual(await runner.runOne(), { status: "lost-authority" });
  assert.equal(h.remaining(), 0);
  const late = harness([fixture(), 1, owned(), owned(), 1, owned(), 0]);
  assert.deepEqual(await createJobRunner(late.host, readJobRunnerConfig({}), fixtureRegistry()).runOne(), { status: "lost-authority" });
});
test("runner boundary never leaks database errors even after a handler settles", async () => {
  const h = harness([fixture(), 1, owned(), owned(), 1, new Error("SQL private-fixture")]);
  await assert.rejects(createJobRunner(h.host, readJobRunnerConfig({}), fixtureRegistry()).runOne(), /^Error: JOB_RUNNER_FAILED$/);
  assert.equal(h.statements.length, 6, "a completion database error must not become a provider retry");
});
test("effective remote deadline uses the smaller handler and runner bounds", async () => {
  const h = harness([fixture(), 1, owned(), owned(), 1, owned(), 1]);
  let observed = false;
  const registry = createJobRegistry([defineJobHandler({ application: "iam", type: "sample", payloadVersion: 1, attemptMs: 1000,
    schema: { parse: () => ({}) }, eligible: () => true, handle: async (_payload, context) => {
      observed = true;
      assert.ok(context.deadline - Date.now() <= 100);
      assert.equal(context.signal.aborted, false);
    } })]);
  assert.deepEqual(await createJobRunner(h.host, readJobRunnerConfig({ IDAMBOX_JOB_ATTEMPT_MS: "100" }), registry).runOne(), { status: "completed" });
  assert.equal(observed, true);
});

test("queue polling preserves due equality and nextAttemptAt then immutable id ordering", async () => {
  const h = harness([undefined]);
  assert.deepEqual(await createJobRunner(h.host, readJobRunnerConfig({}), fixtureRegistry()).runOne(), { status: "idle" });
  assert.match(h.statements[0].sql, /order by "j_nextAttemptAt" asc, "j_id" asc/);
  assert.match(h.statements[0].sql, /"j_nextAttemptAt" <=/);
});
test("shared Keycloak configuration is eligible with both application flags off", () => {
  const environment = { IDAMBOX_KEYCLOAK_PROVISIONING: "true", IDAMBOX_APP_CSRM_ENABLED: "false", IDAMBOX_APP_LMS_ENABLED: "false",
    KEYCLOAK_BASE_URL: "https://identity.invalid", KEYCLOAK_REALM: "fixture", KEYCLOAK_ADMIN_CLIENT_ID: "fixture",
    KEYCLOAK_ADMIN_CLIENT_SECRET: "fixture-only" };
  assert.equal(keycloakJobEligible(environment), true);
  assert.throws(() => keycloakJobEligible({ ...environment, IDAMBOX_KEYCLOAK_SYNC_ATTEMPT_MS: "31000" }), /Keycloak sync requires/);
});
test("attempt deadline aborts an injected provider and records only the timeout code", async () => {
  const h = harness([fixture(), 1, owned(), owned(), 1, owned(), 1]);
  const registry = createJobRegistry([defineJobHandler({ application: "iam", type: "sample", payloadVersion: 1, attemptMs: 100,
    schema: { parse: () => ({}) }, eligible: () => true,
    handle: async (_payload, { signal }) => new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true })),
  })]);
  assert.deepEqual(await createJobRunner(h.host, readJobRunnerConfig({}), registry).runOne(), { status: "pending" });
  assert.ok(h.statements.at(-1)?.bindings.includes("JOB_ATTEMPT_TIMEOUT"));
});
test("failed eligibility is deferred and SQLite reserves writes before refunding", async () => {
  const h = harness([0, fixture(), 1, owned(), 0, { j_id: 1 }, 1], { dialect: "sqlite" });
  const registry = fixtureRegistry(undefined, () => { throw new Error("private-fixture"); });
  assert.deepEqual(await createJobRunner(h.host, readJobRunnerConfig({}), registry).runOne(), { status: "deferred" });
  assert.match(h.statements[4].sql, /^update .*where 1 = 0$/);
  assert.match(h.statements.at(-1)?.sql ?? "", /julianday\('now'\)/);
  assert.equal(h.remaining(), 0);
});
test("refund database failures stay sanitized and never dispatch disabled work", async () => {
  const h = harness([fixture(), 1, owned(), { j_id: 1 }, new Error("private-fixture")]);
  const registry = fixtureRegistry(async () => assert.fail("disabled work"), () => false);
  await assert.rejects(createJobRunner(h.host, readJobRunnerConfig({}), registry).runOne(), /^Error: JOB_RUNNER_FAILED$/);
});
