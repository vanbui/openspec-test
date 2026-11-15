import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { Database } from "@strapi/database";
import { createJobStore, jobDatabaseNow, type EnqueueJob } from "../src/platform/jobs/store";
import { assertJobDatabaseInvariants, jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { JOB_INTEGER_MAX } from "../src/platform/jobs/contracts";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { bootPlatformJobRuntime } from "./helpers/platform-job-runtime";

const input = (dedupeKey: string, extra: Partial<EnqueueJob> = {}): EnqueueJob => ({
  application: "iam", type: "store-probe", dedupeKey, payload: { versioned: true }, payloadVersion: 1,
  nextAttemptAt: "2000-01-01T00:00:00.000Z", ...extra,
});

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`job enqueue and claim across independent connections on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600_000,
  }, async (suite) => {
    const runtime = await bootPlatformJobRuntime(dialect);
    const host = () => runtime.strapi as unknown as Core.Strapi;
    const peer = new Database({ ...host().db.config, connection: { ...host().db.config.connection } });
    peer.metadata = host().db.metadata;
    const layout = jobDatabaseLayout(host());
    const c = layout.columns;
    const first = createJobStore(host());
    const second = createJobStore({ db: peer });
    const query = () => host().db.getConnection(layout.table);
    const clear = async () => {
      await host().db.getConnection(layout.link.name).delete(); await query().delete();
    };
    const update = (id: number, values: Record<string, unknown>) => query().where(c.id, id)
      .update(Object.fromEntries(Object.entries(values).map(([key, value]) => [c[key as keyof typeof c], value])));
    try {
      await suite.test("simultaneous identical enqueues produce one durable identity", async () => {
        const jobs = await Promise.all([first.enqueue(input("same")), second.enqueue(input("same"))]);
        assert.equal(jobs[0].id, jobs[1].id);
        assert.equal((await query()).length, 1);
        await assertJobDatabaseInvariants(host());
        await clear();
      });
      await suite.test("simultaneous claimers receive exactly one authority", async () => {
        const enqueued = await first.enqueue(input("contended"));
        const results = await Promise.all([first.claim(), second.claim()]);
        const owners = results.filter((result) => result?.status === "claimed");
        assert.equal(owners.length, 1);
        const winner = owners[0];
        assert.ok(winner?.status === "claimed");
        assert.equal(winner.job.id, enqueued.id);
        assert.equal(winner.job.attempts, 1);
        assert.equal(winner.job.generation, 2);
        const persisted = await query().first();
        assert.equal(persisted[c.leaseOwner], winner.job.leaseOwner);
        assert.equal(persisted[c.attempts], 1);
        await assertJobDatabaseInvariants(host());
        await clear();
      });
      await suite.test("application and type scopes keep identical raw keys separate", async () => {
        const jobs = await Promise.all([
          first.enqueue(input("scoped")), second.enqueue(input("scoped", { application: "lms" })),
          first.enqueue(input("scoped", { type: "other-probe" })),
        ]);
        assert.equal(new Set(jobs.map((job) => job.id)).size, 3);
        assert.equal(new Set(jobs.map((job) => job.scopedDedupeKey)).size, 3);
        await clear();
      });
      await suite.test("collision refuses reuse and leaves the existing raw tuple untouched", async () => {
        const original = await first.enqueue(input("collision"));
        await update(original.id, { type: "different-raw-type" });
        await assert.rejects(second.enqueue(input("collision")), /JOB_DEDUPE_COLLISION/);
        assert.equal((await query().first())[c.type], "different-raw-type");
        assert.equal((await query()).length, 1);
        await clear();
      });
      await suite.test("all terminal states retain singleton identity and history on replay", async () => {
        for (const status of ["completed", "cancelled", "dead-letter"]) {
          const original = await first.enqueue(input(status));
          await update(original.id, { status, attempts: 10, generation: 9,
            completedAt: dialect === "sqlite" ? Date.now() : new Date() });
          const replay = await second.enqueue(input(status, { payload: { replacement: true }, maxAttempts: 20 }));
          assert.equal(replay.id, original.id); assert.equal(replay.status, status);
          assert.equal(replay.generation, 9); assert.equal(replay.attempts, 10); assert.equal(replay.maxAttempts, 10);
          assert.deepEqual(replay.payload, { versioned: true });
        }
        await assertJobDatabaseInvariants(host());
        await clear();
      });
      await suite.test("disabled ownership consumes no attempt while IAM stays eligible", async () => {
        const disabled = await first.enqueue(input("disabled", { application: "lms" }));
        assert.equal(await first.claim(), null);
        assert.equal((await query().where(c.id, disabled.id).first())[c.attempts], 0);
        assert.equal((await query().where(c.id, disabled.id).first())[c.generation], 1);
        const shared = await second.enqueue(input("shared"));
        const result = await first.claim(); assert.ok(result?.status === "claimed");
        assert.equal(result.job.id, shared.id);
        await clear();
      });
      await suite.test("application disabled after candidate read cannot be claimed", async () => {
        let reads = 0;
        const toggled = createJobStore(host(), { enabled: () => ++reads <= 3 });
        await first.enqueue(input("toggled"));
        assert.equal(await toggled.claim(), null);
        assert.equal((await query().first())[c.attempts], 0);
        await clear();
      });
      await suite.test("future work is not claimed and an empty queue returns null", async () => {
        assert.equal(await first.claim(), null);
        await first.enqueue(input("future", { nextAttemptAt: "2099-01-01T00:00:00.000Z" }));
        assert.equal(await second.claim(), null);
        await clear();
      });
      await suite.test("stable due order and before/equal/after database-time boundaries", async () => {
        // Freeze only the SQL clock expression, retaining real engine comparisons and conditional updates.
        const epoch = Date.parse("2026-01-01T00:00:00.000Z");
        const fixed = createJobStore(host(), { now: (trx, offset) => trx.raw("?", [dialect === "sqlite" ? epoch + offset : new Date(epoch + offset)]) });
        const equalFirst = await first.enqueue(input("equal-first", { nextAttemptAt: epoch }));
        const equalSecond = await first.enqueue(input("equal-second", { nextAttemptAt: epoch }));
        const before = await first.enqueue(input("before", { nextAttemptAt: epoch - 1 }));
        await first.enqueue(input("after", { nextAttemptAt: epoch + 1 }));
        for (const expected of [before, equalFirst, equalSecond]) {
          const claimed = await fixed.claim(); assert.ok(claimed?.status === "claimed");
          assert.equal(claimed.job.id, expected.id);
        }
        assert.equal(await fixed.claim(), null);
        await clear();
      });
      await suite.test("expired lease is reclaimed with a new generation and owner", async () => {
        const original = await first.enqueue(input("expired"));
        const old = await first.claim(); assert.ok(old?.status === "claimed");
        await update(original.id, { leaseExpiresAt: dialect === "sqlite" ? 0 : new Date(0) });
        const reclaimed = await second.claim(); assert.ok(reclaimed?.status === "claimed");
        assert.equal(reclaimed.job.generation, old.job.generation + 1);
        assert.equal(reclaimed.job.attempts, 2); assert.notEqual(reclaimed.job.leaseOwner, old.job.leaseOwner);
        await assertJobDatabaseInvariants(host());
        await clear();
      });
      await suite.test("expired final attempt becomes durable dead-letter without another attempt", async () => {
        const original = await first.enqueue(input("exhausted", { maxAttempts: 1 }));
        assert.equal((await first.claim())?.status, "claimed");
        await update(original.id, { leaseExpiresAt: dialect === "sqlite" ? 0 : new Date(0) });
        assert.deepEqual(await second.claim(), { status: "exhausted", id: original.id });
        const terminal = await first.enqueue(input("exhausted"));
        assert.equal(terminal.status, "dead-letter"); assert.equal(terminal.attempts, 1);
        assert.equal(terminal.leaseOwner, null); assert.ok(terminal.completedAt);
        await assertJobDatabaseInvariants(host());
        await clear();
      });
      await suite.test("generation overflow refuses without consuming an attempt", async () => {
        const original = await first.enqueue(input("overflow"));
        await update(original.id, { generation: JOB_INTEGER_MAX });
        await assert.rejects(second.claim(), /JOB_GENERATION_OVERFLOW/);
        assert.equal((await query().first())[c.attempts], 0);
        await clear();
      });
      await suite.test("user relation and stable key agree after enqueue", async () => {
        const user = await runtime.strapi.documents("api::idambox-user.idambox-user").create({ data: {
          username: "job-store", email: "job-store@example.test", displayName: "Job Store", accountStatus: "inactive",
        } });
        const job = await second.enqueue(input("bound", { userDocumentId: user.documentId }));
        assert.equal(job.userDocumentId, user.documentId);
        await assertJobDatabaseInvariants(host());
        await assert.rejects(first.enqueue(input("missing-user", { userDocumentId: "missing" })), /JOB_DATABASE_USER_MISMATCH/);
        assert.equal((await query()).length, 1, "failed relation insert rolls back its job");
        await clear();
      });
      if (dialect === "postgres") {
        await suite.test("lock wait past due uses fresh clock_timestamp rather than transaction start", async () => {
          const job = await first.enqueue(input("wait-time"));
          const blocker = await host().db.connection.transaction();
          try {
            await blocker(layout.table).where(c.id, job.id).forUpdate().first();
            // Hold this row until the deciding SELECT is observed waiting for its row lock.
            await blocker(layout.table).where(c.id, job.id).update({ [c.nextAttemptAt]: jobDatabaseNow(host(), blocker, 100) });
            let observed = false;
            let mark!: () => void;
            const waiting = new Promise<void>((resolve) => { mark = resolve; });
            const listener = (event: { sql: string }) => {
              if (/^select /.test(event.sql) && /for update/.test(event.sql) && event.sql.includes(layout.table)) { observed = true; mark(); }
            };
            peer.connection.on("query", listener);
            const claiming = second.claim();
            // The candidate sees the old due time; after the lock wait, eligibility must use fresh database time.
            await Promise.race([waiting, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Claim did not reach row lock")), 5000))]);
            await blocker.raw("select pg_sleep(0.15)");
            await blocker.commit();
            const result = await claiming;
            peer.connection.removeListener("query", listener);
            assert.ok(observed); assert.ok(result?.status === "claimed");
          } finally { if (!blocker.isCompleted()) await blocker.rollback(); }
          await clear();
        });
      }
      await peer.destroy();
      await suite.test("restart retains an enqueued job and claims it once", async () => {
        const original = await first.enqueue(input("restart"));
        await runtime.restart();
        const resumed = createJobStore(host());
        const result = await resumed.claim(); assert.ok(result?.status === "claimed");
        assert.equal(result.job.id, original.id); assert.equal(await resumed.claim(), null);
        await assertJobDatabaseInvariants(host());
      });
    } finally {
      await peer.destroy();
      await runtime.close();
    }
  });
}
