import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { startKeycloakSyncWorker, stopKeycloakSyncWorker, workerCoordinationMs } from "../src/iam/keycloak-sync/worker";
import { readKeycloakSyncConfig } from "../src/iam/keycloak-sync/config";
import { startJobWorker, stopJobWorker } from "../src/platform/jobs/lifecycle";
import { readJobRunnerConfig } from "../src/platform/jobs/config";
import { createIamJobRegistry } from "../src/iam/keycloak-sync/job-handler";
import { createJobTransitions, retryDelayMs } from "../src/platform/jobs/transitions";
import { scopedJobDedupeKey } from "../src/platform/jobs/contracts";
import type { StoredJob } from "../src/platform/jobs/store";
import { withIdentityUserLock } from "../src/iam/identity/user-lock";

const env = { IDAMBOX_KEYCLOAK_PROVISIONING: "true", KEYCLOAK_BASE_URL: "http://127.0.0.1:9999", KEYCLOAK_REALM: "test",
  KEYCLOAK_ADMIN_CLIENT_ID: "test", KEYCLOAK_ADMIN_CLIENT_SECRET: "test-secret", IDAMBOX_KEYCLOAK_SYNC_POLL_MS: "1",
  IDAMBOX_KEYCLOAK_SYNC_LEASE_MS: "1200", IDAMBOX_KEYCLOAK_SYNC_ATTEMPT_MS: "100",
  IDAMBOX_JOB_POLL_MS: "100", IDAMBOX_JOB_LEASE_MS: "1200", IDAMBOX_JOB_ATTEMPT_MS: "100" };

test("stalled claim dependency cannot prevent bounded teardown or start a second worker", async (t) => {
  const keepAlive = setInterval(() => {}, 1000);
  t.after(() => clearInterval(keepAlive));
  const config = readKeycloakSyncConfig(env); assert.ok(config);
  const warnings: string[] = [];
  const strapi = { log: { warn: (message: string) => warnings.push(message) } } as unknown as Core.Strapi;
  let entered!: () => void; let release!: () => void; let claims = 0;
  const arrived = new Promise<void>((resolve) => { entered = resolve; });
  const stalled = new Promise<null>((resolve) => { release = () => resolve(null); });
  const runner = { runOne: async () => { claims++; entered(); await stalled; return { status: "idle" as const }; } };
  assert.equal(startJobWorker(strapi, env, { runner }), true);
  await arrived;
  try {
    const started = Date.now();
    await stopJobWorker(strapi);
    assert.ok(Date.now() - started <= readJobRunnerConfig(env).leaseMs + 250);
    assert.ok(warnings.some((message) => message === "JOB_SHUTDOWN_TIMEOUT"));
    assert.equal(startJobWorker(strapi, env, { runner }), false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(claims, 1);
  } finally { release(); }
  await stopJobWorker(strapi);
  assert.ok(workerCoordinationMs(config) * 12 + config.attemptMs < config.leaseMs);
});

function transactionHost() {
  const statements: string[] = []; let rolledBack = false;
  const relation = { type: "relation", joinTable: { name: "link", joinColumn: { name: "source_id" }, inverseJoinColumn: { name: "user_id" } } };
  const attributes = Object.fromEntries(["id", "documentId", "sourceIdentityKey", "userDocumentId"].map((name) => [name, { columnName: name }]));
  const trx = { raw: async (sql: string) => { statements.push(sql); } } as unknown as Knex.Transaction;
  const strapi = { db: { dialect: { client: "postgres" }, inTransaction: () => false,
    metadata: { get: () => ({ tableName: "table", attributes: { ...attributes, serviceUser: relation, idamboxUser: relation } }) },
    transaction: async (work: (context: { trx: Knex.Transaction }) => Promise<unknown>) => {
      try { return await work({ trx }); } catch (error) { rolledBack = true; throw error; }
    },
  } } as unknown as Core.Strapi;
  return { strapi, statements, rolledBack: () => rolledBack };
}

test("worker bounds use SET LOCAL and aborted coordination rolls back; ordinary writes receive no timeouts", async () => {
  const host = transactionHost();
  await withIdentityUserLock(host.strapi, undefined, async () => true);
  assert.deepEqual(host.statements, []);
  await withIdentityUserLock(host.strapi, undefined, async () => true, { timeoutMs: 100 });
  assert.deepEqual(host.statements, ["SET LOCAL lock_timeout = '100ms'", "SET LOCAL statement_timeout = '100ms'"]);
  const controller = new AbortController();
  await assert.rejects(withIdentityUserLock(host.strapi, undefined, async () => { controller.abort(); }, { timeoutMs: 100, signal: controller.signal }), /IAM_WORKER_STOPPED/);
  assert.equal(host.rolledBack(), true);
});


test("a database timeout escapes the worker lock transaction for normal rollback", async () => {
  const host = transactionHost();
  const timeout = Object.assign(new Error("statement timeout"), { code: "57014" });
  await assert.rejects(withIdentityUserLock(host.strapi, undefined, async () => { throw timeout; }, { timeoutMs: 100 }),
    (error) => error === timeout);
  assert.equal(host.rolledBack(), true);
});


test("stopping during the poll delay removes a settled worker so it can restart", async (t) => {
  const keepAlive = setInterval(() => {}, 1000);
  t.after(() => clearInterval(keepAlive));
  const strapi = { log: { warn: () => {} } } as unknown as Core.Strapi;
  let entered!: () => void; let claims = 0;
  const runner = { runOne: async () => { claims++; entered(); return { status: "idle" as const }; } };
  const idleEnv = { ...env, IDAMBOX_JOB_POLL_MS: "100" };
  for (let run = 0; run < 2; run++) {
    const arrived = new Promise<void>((resolve) => { entered = resolve; });
    assert.equal(startJobWorker(strapi, idleEnv, { runner }), true);
    await arrived;
    await new Promise<void>((resolve) => setImmediate(resolve));
    await stopJobWorker(strapi);
  }
  assert.equal(claims, 2);
});


test("off mode is inert and the registered identity handler remains ineligible", async () => {
  const strapi = {} as Core.Strapi;
  for (const environment of [{}, { IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_JOB_POLL_MS: "invalid" }]) {
    startKeycloakSyncWorker(strapi, environment, { client: {
      disableUser: async () => assert.fail("off-mode client"), endUserSessions: async () => assert.fail("off-mode client"),
    } });
    await stopKeycloakSyncWorker(strapi);
    const registry = createIamJobRegistry(strapi, environment);
    assert.equal(registry.resolve("iam", "keycloak-sync")?.eligible(), false);
  }
});

test("generic worker config has safe bounds and overflow-safe capped full-jitter backoff", () => {
  assert.deepEqual(readJobRunnerConfig({}), { pollMs: 5000, leaseMs: 60000, attemptMs: 30000, maxAttempts: 10 });
  for (const extra of [{ IDAMBOX_JOB_POLL_MS: "0" }, { IDAMBOX_JOB_LEASE_MS: "NaN" },
    { IDAMBOX_JOB_ATTEMPT_MS: "59001" }, { IDAMBOX_JOB_MAX_ATTEMPTS: "101" }]) {
    assert.throws(() => readJobRunnerConfig(extra), /JOB_CONFIG_INVALID/);
  }
  assert.equal(retryDelayMs(1, () => 0), 0);
  assert.equal(retryDelayMs(2, () => 1), 2000);
  assert.equal(retryDelayMs(100, () => 0.5), 1800000);
  assert.equal(retryDelayMs(100, () => 1), 3600000);
  assert.throws(() => retryDelayMs(2147483647, () => 0), /JOB_ATTEMPTS_INVALID/);
});

// This fake models conditional row updates, not a second job implementation. Production transitions and handlers run unchanged.
function handlerHost(subject: string | null = "subject") {
  const payload = { operation: "disableAndEndSessions", externalSubject: subject, userDocumentId: "person", generation: 0 };
  const row: StoredJob = { id: 1, application: "iam", type: "keycloak-sync", dedupeKey: "person",
    scopedDedupeKey: scopedJobDedupeKey("iam", "keycloak-sync", "person"), payload, payloadVersion: 1,
    status: "processing", attempts: 1, maxAttempts: 2, generation: 2, nextAttemptAt: 1000,
    leaseOwner: "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c", leaseExpiresAt: Date.now() + 60000,
    userDocumentId: "person" };
  const attributes = Object.fromEntries([...Object.keys(row), "documentId", "sourceIdentityKey", "completedAt", "lastErrorCode"]
    .map(name => [name, { columnName: name }]));
  const relation = { type: "relation", joinTable: { name: "link", joinColumn: { name: "job_id" }, inverseJoinColumn: { name: "user_id" } } };
  const raw = (sql: string, bindings: unknown[] = []) => {
    if (sql.startsWith("SET LOCAL")) return Promise.resolve();
    if (sql.startsWith("cast(? as timestamp)")) return Number(bindings[0]) + Number(bindings[1]);
    return Date.now() + Number(bindings[0] ?? 0);
  };
  const query = () => {
    const conditions: Array<[string, unknown, unknown?]> = [];
    const builder = {
      select: (_selection: unknown) => builder,
      where: (key: string, value: unknown, third?: unknown) => { conditions.push([key, value, third]); return builder; },
      first: () => builder,
      forUpdate: () => builder,
      then: (resolve: (value: StoredJob) => unknown) => Promise.resolve({ ...row }).then(resolve),
      update: async (values: Record<string, unknown>) => {
        const record = row as unknown as Record<string, unknown>;
        if (!conditions.every(([key, value, third]) => third === undefined ? record[key] === value : Number(record[key]) > Number(third))) return 0;
        Object.assign(row, values); return 1;
      },
    };
    return builder;
  };
  const trx = Object.assign(query, { raw }) as unknown as Knex.Transaction;
  const host = { db: { dialect: { client: "postgres" }, inTransaction: () => false,
    metadata: { get: () => ({ tableName: "jobs", attributes: { ...attributes, serviceUser: relation, idamboxUser: relation } }) },
    connection: { transaction: async (work: (trx: Knex.Transaction) => Promise<unknown>) => work(trx) },
    transaction: async (work: (context: { trx: Knex.Transaction }) => Promise<unknown>) => work({ trx }),
  }, documents: (uid: string) => uid === "api::idambox-user.idambox-user"
    ? { findOne: async () => ({ documentId: "person", accountStatus: "inactive", externalSubject: subject, grantsGeneration: 0 }) }
    : { findFirst: async () => ({ ...row, idamboxUser: { documentId: "person" } }) },
  } as unknown as Core.Strapi;
  const authority = () => ({ id: row.id, generation: row.generation, leaseOwner: row.leaseOwner! });
  const dispatch = async (dependencies: Parameters<typeof createIamJobRegistry>[2] = {}, job = { ...row }) => {
    const handler = createIamJobRegistry(host, env, dependencies).resolve("iam", "keycloak-sync")!;
    await handler.prepare(payload, 1)({ job, signal: new AbortController().signal, deadline: Date.now() + 10000 });
  };
  return { host, row, authority, dispatch };
}

test("stale generation and owner settlements lose authority before any remote call", async () => {
  for (const change of [{ generation: 1 }, { leaseOwner: "3b7feb14-25c0-4db1-bb6b-cfda9bf5891c" }]) {
    const fake = handlerHost();
    const old = { ...fake.authority(), ...change };
    const before = { ...fake.row };
    assert.deepEqual(await createJobTransitions(fake.host).complete(old), { status: "lost-authority" });
    let calls = 0;
    await fake.dispatch({ client: { disableUser: async () => { calls++; }, endUserSessions: async () => { calls++; } } },
      { ...fake.row, ...change });
    assert.equal(calls, 0);
    assert.deepEqual(fake.row, before);
  }
});

test("subjectless work completes without constructing a client", async (t) => {
  const fake = handlerHost(null);
  let clients = 0;
  const module = require("../src/keycloak/admin-client") as typeof import("../src/keycloak/admin-client");
  const descriptor = Object.getOwnPropertyDescriptor(module, "KeycloakAdminClient")!;
  Object.defineProperty(module, "KeycloakAdminClient", { configurable: true,
    get: () => { clients++; throw new Error("CLIENT_MUST_NOT_BE_CONSTRUCTED"); },
  });
  t.after(() => Object.defineProperty(module, "KeycloakAdminClient", descriptor));
  await fake.dispatch();
  assert.equal(clients, 0);
  assert.equal(fake.row.status, "completed");
  assert.equal(fake.row.leaseOwner, null);
});

test("remote failure retries with capped jitter then dead-letters on exhaustion", async () => {
  const fake = handlerHost();
  fake.row.attempts = 99; fake.row.maxAttempts = 100;
  let calls = 0;
  const dependencies = { random: () => 1, client: {
    disableUser: async () => { calls++; throw new Error("unavailable"); },
    endUserSessions: async () => assert.fail("disable failed"),
  } };
  const started = Date.now();
  await fake.dispatch(dependencies);
  assert.equal(fake.row.status, "pending");
  assert.ok(Number(fake.row.nextAttemptAt) >= started + 3600000);
  assert.ok(Number(fake.row.nextAttemptAt) <= Date.now() + 3600000);
  assert.equal(fake.row.lastErrorCode, "KEYCLOAK_UNAVAILABLE");
  Object.assign(fake.row, { status: "processing", attempts: 100, generation: 3,
    leaseOwner: "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c", leaseExpiresAt: Date.now() + 60000 });
  await fake.dispatch(dependencies);
  assert.equal(fake.row.status, "dead-letter");
  assert.equal(fake.row.leaseOwner, null);
  assert.ok(fake.row.completedAt);
  assert.equal(calls, 2);
});

test("provisioning alone gates identity eligibility for every LMS and CSRM flag pair", () => {
  for (const lms of ["true", "false"]) for (const csrm of ["true", "false"]) {
    const flags = { IDAMBOX_APP_LMS_ENABLED: lms, IDAMBOX_APP_CSRM_ENABLED: csrm };
    assert.equal(createIamJobRegistry({} as Core.Strapi, { ...flags, IDAMBOX_KEYCLOAK_PROVISIONING: "false" })
      .resolve("iam", "keycloak-sync")?.eligible(), false);
    assert.equal(createIamJobRegistry({} as Core.Strapi, { ...env, ...flags })
      .resolve("iam", "keycloak-sync")?.eligible(), true);
  }
});

test("one worker never dispatches concurrently and restarts after a drained stop", async (t) => {
  const keepAlive = setInterval(() => {}, 1000);
  t.after(() => clearInterval(keepAlive));
  const host = { log: { warn: () => assert.fail("unexpected worker warning") } } as unknown as Core.Strapi;
  let entered!: () => void; let release!: () => void; let calls = 0; let active = 0; let peak = 0;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const arrived = new Promise<void>(resolve => { entered = resolve; });
  const runner = { runOne: async () => { calls++; active++; peak = Math.max(peak, active); entered(); await blocked; active--; return { status: "idle" as const }; } };
  try {
    assert.equal(startJobWorker(host, env, { runner }), true);
    await arrived;
    assert.equal(startJobWorker(host, env, { runner }), false);
    await new Promise(resolve => setTimeout(resolve, 250));
    assert.equal(calls, 1);
    assert.equal(peak, 1);
    release();
    await stopJobWorker(host);
    await stopJobWorker(host);
    const restarted = new Promise<void>(resolve => { entered = resolve; });
    assert.equal(startJobWorker(host, env, { runner }), true);
    await restarted;
    await stopJobWorker(host);
    assert.equal(calls, 2);
    assert.equal(active, 0);
  } finally { release(); await stopJobWorker(host); }
});
