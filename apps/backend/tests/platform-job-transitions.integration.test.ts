import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { Database } from "@strapi/database";
import { createJobStore, jobDatabaseNow, type EnqueueJob } from "../src/platform/jobs/store";
import { createJobTransitions, type JobAuthority } from "../src/platform/jobs/transitions";
import { assertJobDatabaseInvariants, jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { JOB_INTEGER_MAX } from "../src/platform/jobs/contracts";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { bootPlatformJobRuntime } from "./helpers/platform-job-runtime";

const epoch = Date.parse("2026-01-01T00:00:00.000Z");
const operations = ["renew", "complete", "retry", "cancel"] as const;
type Operation = typeof operations[number];
type Transitions = ReturnType<typeof createJobTransitions>;
const input = (dedupeKey: string, extra: Partial<EnqueueJob> = {}): EnqueueJob => ({
  application: "iam", type: "transition-probe", dedupeKey, payload: { safe: true }, payloadVersion: 1,
  nextAttemptAt: "2000-01-01T00:00:00.000Z", ...extra,
});
function invoke(transitions: Transitions, operation: Operation, authority: JobAuthority) {
  return operation === "retry" ? transitions.retry(authority, "REMOTE_TIMEOUT") : transitions[operation](authority);
}
function milliseconds(value: unknown): number {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  assert.equal(typeof value, "string");
  const text = String(value);
  return new Date(/(?:Z|\+00:00)$/.test(text) ? text : `${text.replace(" ", "T")}Z`).getTime();
}

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`job transitions across independent connections on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600_000,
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
    const now = (trx: Knex.Transaction, offset: number) => trx.raw("?", [instant(clock + offset)]);
    const firstStore = createJobStore(host, { now });
    const secondStore = createJobStore({ db: peer }, { now });
    const first = createJobTransitions(host, { now, random: () => 1 });
    const second = createJobTransitions({ db: peer }, { now, random: () => 1 });
    const update = (id: number, values: Record<string, unknown>) => query().where(c.id, id)
      .update(Object.fromEntries(Object.entries(values).map(([key, value]) => [c[key as keyof typeof c], value])));
    const clear = async () => {
      await host.db.getConnection(layout.link.name).delete(); await query().delete(); clock = epoch;
    };
    const claim = async (key: string, maxAttempts = 10) => {
      await firstStore.enqueue(input(key, { maxAttempts }));
      const result = await firstStore.claim(1000);
      assert.ok(result?.status === "claimed");
      return result.job;
    };
    const read = (key: string) => firstStore.enqueue(input(key));
    try {
      await suite.test("empty queue grants no claim or later transition authority", async () => {
        assert.equal(await secondStore.claim(), null);
        for (const operation of operations) assert.deepEqual(await invoke(second, operation, {
          id: 1, generation: 1, leaseOwner: "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c",
        }), { status: "lost-authority" });
      });
      await suite.test("claim due time immediately before, equal and after is inclusive", async () => {
        for (const difference of [-1, 0, 1]) {
          await firstStore.enqueue(input(`due-${difference}`, { nextAttemptAt: epoch + difference }));
          assert.equal((await secondStore.claim())?.status ?? null, difference <= 0 ? "claimed" : null);
          await clear();
        }
      });
      for (const operation of operations) {
        for (const difference of [-1, 0, 1]) {
          await suite.test(`${operation} at ${difference} ms from expiry`, async () => {
            const key = `${operation}-expiry-${difference}`;
            const owned = await claim(key);
            clock = epoch + 1000 + difference;
            const before = await query().where(c.id, owned.id).first();
            const result = await invoke(second, operation, owned);
            assert.equal(result.status, difference < 0 ? ({ renew: "renewed", complete: "completed", retry: "pending", cancel: "cancelled" } as const)[operation] : "lost-authority");
            const after = await query().where(c.id, owned.id).first();
            if (difference >= 0) assert.deepEqual(after, before, "expired writes change zero rows");
            else {
              const stored = await read(key);
              assert.equal(stored.attempts, 1); assert.equal(stored.generation, 2);
              if (operation === "renew") {
                assert.equal(stored.leaseOwner, owned.leaseOwner);
                assert.equal(milliseconds(stored.leaseExpiresAt), clock + 60_000);
                assert.equal(stored.completedAt, null);
              } else {
                assert.equal(stored.leaseOwner, null); assert.equal(stored.leaseExpiresAt, null);
                assert.equal(stored.completedAt == null, operation === "retry");
              }
            }
            await assertJobDatabaseInvariants(host); await clear();
          });
        }
        for (const stale of ["wrong-owner", "old-generation", "expired", "pending", "completed", "cancelled", "dead-letter"] as const) {
          await suite.test(`${operation} refuses ${stale} with zero row changes`, async () => {
            const key = `${operation}-${stale}`;
            const owned = await claim(key);
            if (stale === "wrong-owner") await update(owned.id, { leaseOwner: "3b7feb14-25c0-4db1-bb6b-cfda9bf5891c" });
            else if (stale === "old-generation") {
              clock += 1000;
              const replacement = await secondStore.claim(); assert.ok(replacement?.status === "claimed");
              assert.equal(replacement.job.generation, owned.generation + 1);
            } else if (stale === "expired") clock += 1001;
            else await update(owned.id, { status: stale, leaseOwner: null, leaseExpiresAt: null,
              completedAt: stale === "pending" ? null : instant(clock), attempts: stale === "dead-letter" ? 10 : 1 });
            const before = await query().where(c.id, owned.id).first();
            assert.deepEqual(await invoke(first, operation, owned), { status: "lost-authority" });
            assert.deepEqual(await query().where(c.id, owned.id).first(), before);
            await assertJobDatabaseInvariants(host); await clear();
          });
        }
        await suite.test(`${operation} refuses authority overflow and preserves maximum generation`, async () => {
          const key = `${operation}-overflow`;
          const owned = await claim(key);
          const before = await query().first();
          await assert.rejects(invoke(second, operation, { ...owned, generation: JOB_INTEGER_MAX + 1 }), /JOB_AUTHORITY_INVALID/);
          assert.deepEqual(await query().first(), before);
          await update(owned.id, { generation: JOB_INTEGER_MAX });
          assert.notEqual((await invoke(second, operation, { ...owned, generation: JOB_INTEGER_MAX })).status, "lost-authority");
          assert.equal((await read(key)).generation, JOB_INTEGER_MAX);
          await assertJobDatabaseInvariants(host); await clear();
        });
      }
      await suite.test("cancellation racing completion yields one terminal winner", async () => {
        const key = "terminal-race";
        const owned = await claim(key);
        const results = await Promise.all([first.cancel(owned), second.complete(owned)]);
        assert.equal(results.filter((result) => result.status === "lost-authority").length, 1);
        const winner = results.find((result) => result.status !== "lost-authority");
        const stored = await read(key);
        assert.equal(stored.status, winner?.status);
        assert.equal(stored.attempts, owned.attempts); assert.equal(stored.generation, owned.generation);
        assert.equal(stored.leaseOwner, null); assert.equal(stored.leaseExpiresAt, null); assert.ok(stored.completedAt);
        await assertJobDatabaseInvariants(host); await clear();
      });
      await suite.test("retry cap and final exhaustion persist coherently", async () => {
        const key = "retry-cap";
        let owned = await claim(key, 14);
        await update(owned.id, { attempts: 13 });
        // The durable attempt count, rather than the caller's stale count, determines delay/exhaustion.
        assert.deepEqual(await second.retry(owned, "REMOTE_TIMEOUT"), { status: "pending" });
        const pending = await read(key);
        assert.equal(pending.attempts, 13); assert.equal(pending.lastErrorCode, "REMOTE_TIMEOUT");
        assert.equal(milliseconds(pending.nextAttemptAt), epoch + 3_600_000);
        assert.equal(pending.leaseOwner, null); assert.equal(pending.leaseExpiresAt, null); assert.equal(pending.completedAt, null);
        assert.equal(await secondStore.claim(), null);
        clock += 3_600_000;
        const next = await secondStore.claim(); assert.ok(next?.status === "claimed"); owned = next.job;
        assert.equal(owned.attempts, 14);
        assert.deepEqual(await first.retry(owned, "REMOTE_TIMEOUT"), { status: "dead-letter" });
        const dead = await read(key);
        assert.equal(dead.attempts, 14); assert.equal(dead.status, "dead-letter");
        assert.equal(dead.leaseOwner, null); assert.equal(dead.leaseExpiresAt, null); assert.ok(dead.completedAt);
        assert.equal(await firstStore.claim(), null);
        await assertJobDatabaseInvariants(host); await clear();
      });
      await suite.test("zero jitter is immediately due and half jitter has the exact bounded delay", async () => {
        for (const [sample, delay] of [[0, 0], [0.5, 500]] as const) {
          const key = `jitter-${delay}`;
          const owned = await claim(key);
          const jitter = createJobTransitions({ db: peer }, { now, random: () => sample });
          assert.deepEqual(await jitter.retry(owned, "REMOTE_TIMEOUT"), { status: "pending" });
          assert.equal(milliseconds((await read(key)).nextAttemptAt), clock + delay);
          await assertJobDatabaseInvariants(host); await clear();
        }
      });
      for (const operation of operations) {
        await suite.test(`${operation} rejects ownership expiring during a real database lock wait`, async () => {
          const productionStore = createJobStore(host);
          const productionTransitions = createJobTransitions({ db: peer });
          const key = `${operation}-lock-wait`;
          const job = await productionStore.enqueue(input(key));
          const acquired = await productionStore.claim(); assert.ok(acquired?.status === "claimed");
          if (dialect === "sqlite") await peer.connection.raw("PRAGMA busy_timeout = 0");
          const blocker = await host.db.connection.transaction();
          let signal!: () => void;
          const reached = new Promise<void>((resolve) => { signal = resolve; });
          const listener = (event: { sql: string }) => {
            if (event.sql.includes(layout.table) && (dialect === "sqlite" ? /where 1 = 0/.test(event.sql) : /for update/.test(event.sql))) signal();
          };
          let transition: ReturnType<typeof invoke> | undefined;
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            if (dialect === "postgres") await blocker(layout.table).where(c.id, job.id).forUpdate().first();
            else await blocker(layout.table).whereRaw("1 = 0").update({ [c.id]: blocker.ref(c.id) });
            await blocker(layout.table).where(c.id, job.id).update({ [c.leaseExpiresAt]: jobDatabaseNow(host, blocker, 30) });
            const before = await blocker(layout.table).where(c.id, job.id).first();
            peer.connection.on("query", listener);
            transition = invoke(productionTransitions, operation, acquired.job);
            // Attach a rejection observer while the blocker is held, then assert the actual result below.
            void transition.catch(() => undefined);
            await Promise.race([reached, new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error("Transition did not reach lock")), 5000);
            })]);
            await new Promise((resolve) => setTimeout(resolve, 80));
            await blocker.commit();
            assert.deepEqual(await transition, { status: "lost-authority" });
            assert.deepEqual(await query().where(c.id, job.id).first(), before);
            await assertJobDatabaseInvariants(host);
          } finally {
            if (timer) clearTimeout(timer);
            peer.connection.removeListener("query", listener);
            if (!blocker.isCompleted()) await blocker.rollback();
            await transition?.catch(() => undefined);
          }
          await clear();
        });
      }
    } finally {
      await peer.destroy(); await runtime.close();
    }
  });
}
