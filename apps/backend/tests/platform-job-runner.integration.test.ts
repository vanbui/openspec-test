import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { Database } from "@strapi/database";
import { readJobRunnerConfig } from "../src/platform/jobs/config";
import { createJobRegistry, defineJobHandler, productionJobRegistry, type JobHandlerContext } from "../src/platform/jobs/registry";
import { createJobRunner, type JobRunnerSeams } from "../src/platform/jobs/runner";
import { createJobStore, type EnqueueJob } from "../src/platform/jobs/store";
import { assertJobDatabaseInvariants, jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { bootPlatformJobRuntime } from "./helpers/platform-job-runtime";

const epoch = Date.parse("2026-01-01T00:00:00.000Z");
const input = (dedupeKey: string, extra: Partial<EnqueueJob> = {}): EnqueueJob => ({
  application: "lms", type: "runner-fixture", dedupeKey, payload: { value: 7 }, payloadVersion: 1,
  nextAttemptAt: epoch, ...extra,
});
for (const dialect of ["sqlite", "postgres"] as const) {
  test(`registered runner dispatch and fences on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600000,
  }, async (suite) => {
    const runtime = await bootPlatformJobRuntime(dialect);
    const host = runtime.strapi as unknown as Core.Strapi;
    const peer = new Database({ ...host.db.config, connection: { ...host.db.config.connection } });
    peer.metadata = host.db.metadata;
    const layout = jobDatabaseLayout(host);
    const c = layout.columns;
    const query = () => host.db.getConnection(layout.table);
    const instant = (ms: number) => dialect === "sqlite" ? ms : new Date(ms);
    let clock = epoch;
    let enabled = true;
    let eligible: () => boolean = () => true;
    let execute: (value: { value: number }, context: JobHandlerContext) => Promise<void> = async () => {};
    const calls: number[] = [];
    const config = readJobRunnerConfig({});
    const now = (trx: Knex.Transaction, offset: number) => trx.raw("?", [instant(clock + offset)]);
    const store = createJobStore(host, { now, enabled: () => enabled });
    const secondStore = createJobStore({ db: peer }, { now, enabled: () => true });
    const registry = createJobRegistry([defineJobHandler({ application: "lms", type: "runner-fixture", payloadVersion: 1, attemptMs: 1000,
      schema: { parse(value: unknown) {
        if (typeof value !== "object" || value === null || !("value" in value) || typeof value.value !== "number") throw new Error("private-fixture");
        return { value: value.value };
      } }, eligible: () => eligible(), handle: async (value, context) => {
        calls.push(value.value);
        assert.ok(context.deadline - Date.now() <= 1000);
        assert.equal(context.signal.aborted, false);
        await execute(value, context);
      } })]);
    const runner = (seams: JobRunnerSeams = {}) => createJobRunner(host, config, registry, { now, enabled: () => enabled, ...seams });
    const read = (key: string) => store.enqueue(input(key));
    const update = (id: number, values: Record<string, unknown>) => query().where(c.id, id)
      .update(Object.fromEntries(Object.entries(values).map(([field, value]) => [c[field as keyof typeof c], value])));
    const clear = async () => {
      await host.db.getConnection(layout.link.name).delete();
      await query().delete();
      clock = epoch; enabled = true; eligible = () => true; execute = async () => {}; calls.length = 0;
    };
    try {
      await suite.test("tracer enqueues one fixture type, validates, dispatches and completes durably", async () => {
        const tracer = runner();
        const job = await tracer.enqueue(input("tracer"));
        assert.equal(job.maxAttempts, 10);
        assert.deepEqual(await tracer.runOne(), { status: "completed" });
        const stored = await read("tracer");
        assert.deepEqual(calls, [7]);
        assert.equal(stored.status, "completed"); assert.equal(stored.attempts, 1); assert.equal(stored.generation, 2);
        assert.equal(stored.leaseOwner, null); assert.equal(stored.leaseExpiresAt, null); assert.ok(stored.completedAt);
        assert.deepEqual(await tracer.runOne(), { status: "idle" });
        await assertJobDatabaseInvariants(host); await clear();
      });
      await suite.test("configured attempt maximum is persisted on validated enqueue", async () => {
        const bounded = createJobRunner(host, readJobRunnerConfig({ IDAMBOX_JOB_MAX_ATTEMPTS: "3" }), registry, { now, enabled: () => true });
        assert.equal((await bounded.enqueue(input("configured"))).maxAttempts, 3);
        await assert.rejects(bounded.enqueue(input("bad", { payload: {} })), /^Error: JOB_PAYLOAD_SCHEMA_INVALID$/);
        assert.equal(Number((await query().count({ count: "*" }).first())?.count), 1);
        await clear();
      });
      for (const stage of ["before-read", "between-read-and-claim", "conditional-claim", "after-claim", "before-dispatch", "handler-eligibility"] as const) {
        await suite.test(`disable ${stage} consumes no attempt and re-enable resumes`, async () => {
          await store.enqueue(input(stage));
          let lmsChecks = 0;
          let eligibilityChecks = 0;
          if (stage === "before-read") enabled = false;
          if (stage === "handler-eligibility") eligible = () => false;
          if (stage === "before-dispatch") eligible = () => ++eligibilityChecks < 2;
          const worker = runner({
            enabled: (application) => {
              if (application !== "lms") return true;
              lmsChecks++;
              if ((stage === "between-read-and-claim" && lmsChecks === 2)
                || (stage === "conditional-claim" && lmsChecks === 3)) enabled = false;
              return enabled;
            },
            afterClaim: async () => { if (stage === "after-claim") enabled = false; },
          });
          const result = await worker.runOne();
          assert.equal(result.status, ["before-read", "between-read-and-claim", "conditional-claim"].includes(stage) ? "idle" : "deferred");
          const deferred = await read(stage);
          assert.equal(deferred.status, "pending"); assert.equal(deferred.attempts, 0);
          assert.equal(deferred.leaseOwner ?? null, null); assert.equal(deferred.leaseExpiresAt ?? null, null);
          const wasDeferred = result.status === "deferred";
          assert.equal(new Date(deferred.nextAttemptAt).getTime(), wasDeferred ? clock + config.pollMs : epoch);
          assert.deepEqual(calls, []);
          enabled = true; eligible = () => true;
          if (wasDeferred) clock += config.pollMs;
          assert.deepEqual(await runner().runOne(), { status: "completed" });
          assert.equal((await read(stage)).attempts, 1); assert.deepEqual(calls, [7]);
          await assertJobDatabaseInvariants(host); await clear();
        });
      }
      await suite.test("an ineligible older type defers so a newer eligible job can complete", async () => {
        let olderEligible = false;
        const olderInput = input("ineligible-head", { application: "iam", type: "ineligible-fixture", nextAttemptAt: epoch - 1 });
        const older = await store.enqueue(olderInput);
        const newer = await store.enqueue(input("eligible-behind"));
        assert.ok(older.id < newer.id);
        const mixedRegistry = createJobRegistry([
          defineJobHandler({ application: "iam", type: "ineligible-fixture", payloadVersion: 1, attemptMs: 1000,
            schema: { parse: () => ({ value: 0 }) }, eligible: () => olderEligible,
            handle: async ({ value }) => { calls.push(value); } }),
          registry.resolve("lms", "runner-fixture")!,
        ]);
        const worker = createJobRunner(host, config, mixedRegistry, { now, enabled: () => true });
        assert.deepEqual(await worker.runOne(), { status: "deferred" });
        const deferred = await store.enqueue(olderInput);
        assert.equal(deferred.status, "pending"); assert.equal(deferred.attempts, 0);
        assert.equal(new Date(deferred.nextAttemptAt).getTime(), clock + config.pollMs);
        assert.equal(deferred.leaseOwner, null); assert.equal(deferred.leaseExpiresAt, null); assert.equal(deferred.completedAt, null);
        assert.deepEqual(calls, []);
        assert.deepEqual(await worker.runOne(), { status: "completed" });
        assert.equal((await read("eligible-behind")).status, "completed");
        assert.deepEqual(calls, [7]);
        olderEligible = true;
        clock += config.pollMs - 1;
        assert.deepEqual(await worker.runOne(), { status: "idle" });
        clock += 2;
        assert.deepEqual(await worker.runOne(), { status: "completed" });
        const completed = await store.enqueue(olderInput);
        assert.equal(completed.status, "completed"); assert.equal(completed.attempts, 1);
        assert.deepEqual(calls, [7, 0]);
        await assertJobDatabaseInvariants(host); await clear();
      });
      await suite.test("deferring a recovered final reservation preserves the earlier execution attempt", async () => {
        await store.enqueue(input("recovered", { maxAttempts: 2 }));
        const original = await secondStore.claim(config.leaseMs);
        assert.ok(original?.status === "claimed");
        clock += config.leaseMs;
        eligible = () => false;
        assert.deepEqual(await runner().runOne(), { status: "deferred" });
        const stored = await read("recovered");
        assert.equal(stored.status, "pending"); assert.equal(stored.attempts, 1); assert.equal(stored.generation, 3);
        assert.equal(new Date(stored.nextAttemptAt).getTime(), clock + config.pollMs);
        eligible = () => true;
        clock += config.pollMs;
        assert.deepEqual(await runner().runOne(), { status: "completed" });
        assert.equal((await read("recovered")).attempts, 2);
        await assertJobDatabaseInvariants(host); await clear();
      });
      for (const difference of [-1, 0, 1]) {
        await suite.test(`due ordering includes equality (${difference} ms) and immutable id tie-break`, async () => {
          const first = await store.enqueue(input("first", { payload: { value: 1 }, nextAttemptAt: epoch + difference }));
          const older = await store.enqueue(input("older", { payload: { value: 0 }, nextAttemptAt: epoch - 2 }));
          const second = await store.enqueue(input("second", { payload: { value: 2 }, nextAttemptAt: epoch + difference }));
          assert.ok(first.id < older.id && older.id < second.id);
          assert.deepEqual(await runner().runOne(), { status: "completed" });
          assert.deepEqual(calls, [0]);
          if (difference > 0) {
            assert.deepEqual(await runner().runOne(), { status: "idle" }); clock++;
          }
          assert.deepEqual(await runner().runOne(), { status: "completed" });
          assert.deepEqual(await runner().runOne(), { status: "completed" });
          assert.deepEqual(calls, [0, 1, 2]);
          await assertJobDatabaseInvariants(host); await clear();
        });
      }
      for (const race of ["lease-equality", "lease-expired", "new-generation", "new-owner", "cancelled"] as const) {
        await suite.test(`compensation refuses ${race} without changing durable state`, async () => {
          await store.enqueue(input(race));
          let before: unknown;
          const worker = runner({ afterClaim: async (job) => {
            enabled = false;
            if (race === "lease-equality") clock += config.leaseMs;
            else if (race === "lease-expired") clock += config.leaseMs + 1;
            else if (race === "new-generation") {
              clock += config.leaseMs;
              const replacement = await secondStore.claim(config.leaseMs);
              assert.ok(replacement?.status === "claimed");
              assert.equal(replacement.job.generation, job.generation + 1);
              assert.equal(replacement.job.attempts, 2);
            } else if (race === "new-owner") await update(job.id, { leaseOwner: "3b7feb14-25c0-4db1-bb6b-cfda9bf5891c" });
            else await update(job.id, { status: "cancelled", leaseOwner: null, leaseExpiresAt: null, completedAt: instant(clock) });
            before = await query().where(c.id, job.id).first();
          } });
          assert.deepEqual(await worker.runOne(), { status: "lost-authority" });
          assert.deepEqual(await query().first(), before);
          assert.deepEqual(calls, []);
          await assertJobDatabaseInvariants(host); await clear();
        });
      }
      for (const invalid of ["unknown", "schema", "version", "oversize", "provider"] as const) {
        await suite.test(`${invalid} fails closed with no private error content`, async () => {
          const job = await store.enqueue(input(invalid));
          if (invalid === "schema") await update(job.id, { payload: JSON.stringify({ private: "private-fixture" }) });
          if (invalid === "version") await update(job.id, { payloadVersion: 2 });
          if (invalid === "oversize") await update(job.id, { payload: JSON.stringify("private-fixture".repeat(10000)) });
          if (invalid === "provider") execute = async () => { throw new Error("private-fixture"); };
          const worker = invalid === "unknown" ? createJobRunner(host, config, productionJobRegistry, { now, enabled: () => true }) : runner();
          if (invalid === "version" || invalid === "oversize") {
            await assert.rejects(worker.runOne(), invalid === "version" ? /^Error: JOB_PAYLOAD_VERSION_UNSUPPORTED$/ : /^Error: JOB_RUNNER_FAILED$/);
            const raw = await query().first();
            assert.equal(raw[c.attempts], 0); assert.equal(raw[c.status], "pending");
          } else {
            assert.deepEqual(await worker.runOne(), { status: "pending" });
            const stored = await read(invalid);
            assert.equal(stored.lastErrorCode, invalid === "unknown" ? "JOB_HANDLER_UNKNOWN" : invalid === "schema" ? "JOB_PAYLOAD_SCHEMA_INVALID" : "JOB_HANDLER_FAILED");
            assert.equal(stored.attempts, 1);
            await assertJobDatabaseInvariants(host);
          }
          assert.equal(calls.length, invalid === "provider" ? 1 : 0);
          await clear();
        });
      }
      await suite.test("late handler settlement cannot complete a recovered newer generation", async () => {
        await store.enqueue(input("late"));
        execute = async () => {
          clock += config.leaseMs;
          const replacement = await secondStore.claim(config.leaseMs);
          assert.ok(replacement?.status === "claimed");
        };
        assert.deepEqual(await runner().runOne(), { status: "lost-authority" });
        const stored = await read("late");
        assert.equal(stored.generation, 3); assert.equal(stored.attempts, 2); assert.equal(stored.status, "processing");
        await assertJobDatabaseInvariants(host); await clear();
      });
      await suite.test("unknown final attempt reaches durable dead-letter", async () => {
        await store.enqueue(input("final", { maxAttempts: 1 }));
        const empty = createJobRunner(host, config, productionJobRegistry, { now, enabled: () => true });
        assert.deepEqual(await empty.runOne(), { status: "dead-letter" });
        const stored = await read("final");
        assert.equal(stored.attempts, 1); assert.equal(stored.lastErrorCode, "JOB_HANDLER_UNKNOWN");
        await assertJobDatabaseInvariants(host); await clear();
      });
    } finally {
      await peer.destroy(); await runtime.close();
    }
  });
}
