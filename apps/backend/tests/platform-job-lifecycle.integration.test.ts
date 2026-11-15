import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { Database } from "@strapi/database";
import { startJobWorker, stopJobWorker } from "../src/platform/jobs/lifecycle";
import { createJobRegistry, defineJobHandler, type JobHandlerContext } from "../src/platform/jobs/registry";
import { createJobStore, type EnqueueJob } from "../src/platform/jobs/store";
import { assertJobDatabaseInvariants, jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { bootPlatformJobRuntime } from "./helpers/platform-job-runtime";

const epoch = Date.parse("2026-01-01T00:00:00.000Z");
const env = { IDAMBOX_JOB_POLL_MS: "100", IDAMBOX_JOB_LEASE_MS: "1100", IDAMBOX_JOB_ATTEMPT_MS: "100", IDAMBOX_JOB_MAX_ATTEMPTS: "1" };
const secret = "private-payload recipient@example.invalid token provider-body";
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
async function until(predicate: () => Promise<boolean>) {
  const deadline = Date.now() + 5000;
  while (!(await predicate())) {
    assert.ok(Date.now() < deadline, "lifecycle state did not settle");
    await delay(20);
  }
}

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`job lifecycle shutdown and restart on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600000,
  }, async (suite) => {
    const runtime = await bootPlatformJobRuntime(dialect);
    let host = runtime.strapi as unknown as Core.Strapi;
    const peer = new Database({ ...host.db.config, connection: { ...host.db.config.connection } });
    peer.metadata = host.db.metadata;
    const peerHost = { db: peer, log: { warn: (code: string) => logs.push(code) } } as unknown as Core.Strapi;
    const logs: string[] = [];
    const capture = () => { host.log.warn = (code: unknown) => { logs.push(String(code)); return host.log; }; };
    capture();
    let clock = epoch;
    const now = (trx: Knex.Transaction, offset: number) => trx.raw("?", [dialect === "sqlite" ? clock + offset : new Date(clock + offset)]);
    const seams = { now, enabled: () => true, random: () => 0 };
    const store = () => createJobStore(host, seams);
    const secondStore = createJobStore(peerHost, seams);
    const input = (dedupeKey: string, maxAttempts = 3): EnqueueJob => ({ application: "lms", type: "lifecycle-fixture",
      dedupeKey, payload: { value: secret }, payloadVersion: 1, nextAttemptAt: epoch, maxAttempts });
    let execute: (context: JobHandlerContext) => Promise<void> = async () => {};
    let calls = 0;
    const registry = createJobRegistry([defineJobHandler({ application: "lms", type: "lifecycle-fixture", payloadVersion: 1,
      attemptMs: 100, eligible: () => true, schema: { parse(value: unknown) {
        assert.deepEqual(value, { value: secret }); return value;
      } }, handle: async (_value, context) => { calls++; await execute(context); } })]);
    const start = (instance = host) => startJobWorker(instance, env, { registry, seams });
    const read = (key: string, maximum = 3) => store().enqueue(input(key, maximum));
    const clear = async () => {
      await stopJobWorker(host); await stopJobWorker(peerHost);
      const { table, link } = jobDatabaseLayout(host);
      await host.db.getConnection(link.name).delete(); await host.db.getConnection(table).delete();
      clock = epoch; calls = 0; logs.length = 0; execute = async () => {};
    };
    let releaseStall: (() => void) | undefined;
    try {
      await suite.test("bounded stalled shutdown refuses a second local worker; another instance recovers expired lease", async () => {
        await store().enqueue(input("stalled"));
        const entered = deferred<AbortSignal>();
        const stalled = deferred<void>();
        releaseStall = () => stalled.resolve();
        execute = async (context) => { entered.resolve(context.signal); await stalled.promise; };
        assert.equal(start(), true);
        assert.equal(start(), false);
        const signal = await entered.promise;
        const processing = await read("stalled");
        assert.equal(processing.status, "processing");
        const before = Date.now();
        await stopJobWorker(host);
        assert.ok(Date.now() - before < 1800);
        assert.equal(signal.aborted, true);
        assert.equal(start(), false);
        assert.equal((await read("stalled")).leaseOwner, processing.leaseOwner);
        clock += 1100;
        execute = async () => {};
        assert.equal(start(peerHost), true);
        await until(async () => (await read("stalled")).status === "completed");
        await stopJobWorker(peerHost);
        const recovered = await read("stalled");
        assert.equal(recovered.attempts, 2);
        assert.equal(recovered.generation, processing.generation + 1);
        stalled.resolve(); await delay(0);
        assert.deepEqual(await read("stalled"), recovered);
        assert.equal(calls, 2);
        assert.equal(start(), true); await stopJobWorker(host);
        assert.deepEqual(logs, ["JOB_SHUTDOWN_TIMEOUT"]);
        await assertJobDatabaseInvariants(host); await clear();
      });
      await suite.test("live foreign lease survives shutdown and actual restart, then expiry is recovered", async () => {
        await store().enqueue(input("foreign"));
        const claim = await secondStore.claim(1100);
        assert.ok(claim?.status === "claimed");
        const foreign = await read("foreign");
        start(); await delay(150); await stopJobWorker(host);
        assert.deepEqual(await read("foreign"), foreign);
        host = await runtime.restart() as unknown as Core.Strapi;
        capture(); peer.metadata = host.db.metadata;
        start(); await delay(150); await stopJobWorker(host);
        assert.equal(calls, 0);
        assert.deepEqual(await read("foreign"), foreign);
        clock += 1100;
        start();
        await until(async () => (await read("foreign")).status === "completed");
        await stopJobWorker(host);
        const recovered = await read("foreign");
        assert.equal(recovered.attempts, 2);
        assert.equal(recovered.generation, foreign.generation + 1);
        assert.equal(calls, 1);
        await assertJobDatabaseInvariants(host); await clear();
      });
      await suite.test("exhaustion persists dead-letter and bounded diagnostics exclude payload content", async () => {
        await store().enqueue(input("exhausted", 1));
        execute = async () => { throw new Error(secret); };
        start();
        await until(async () => (await read("exhausted", 1)).status === "dead-letter");
        await stopJobWorker(host);
        const dead = await read("exhausted", 1);
        assert.equal(dead.attempts, 1); assert.equal(dead.maxAttempts, 1);
        assert.equal(dead.lastErrorCode, "JOB_HANDLER_FAILED");
        assert.ok(dead.lastErrorCode.length <= 120);
        assert.equal(dead.leaseOwner, null); assert.equal(dead.leaseExpiresAt, null);
        assert.ok(dead.completedAt);
        // Force a coordination rejection containing private content to exercise the logger boundary too.
        startJobWorker(host, env, { runner: { runOne: async () => { throw new Error(secret); } } });
        await until(async () => logs.length > 0);
        await stopJobWorker(host);
        assert.ok(logs.every((code) => code === "JOB_RUNNER_FAILED"));
        assert.equal(JSON.stringify(logs).includes(secret), false);
        await assertJobDatabaseInvariants(host); await clear();
      });
    } finally {
      releaseStall?.(); await delay(0);
      await stopJobWorker(host); await stopJobWorker(peerHost);
      await peer.destroy(); await runtime.close();
    }
  });
}
