import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { JOB_UID, scopedJobDedupeKey } from "../src/platform/jobs/contracts";
import { createJobStore } from "../src/platform/jobs/store";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { bootPlatformJobRuntime, PLATFORM_JOB_BACKEND_DIR } from "./helpers/platform-job-runtime";

const provisioning = {
  IDAMBOX_KEYCLOAK_PROVISIONING: "true", KEYCLOAK_BASE_URL: "http://127.0.0.1:1", KEYCLOAK_REALM: "fixture",
  KEYCLOAK_ADMIN_CLIENT_ID: "fixture", KEYCLOAK_ADMIN_CLIENT_SECRET: "fixture-secret", KEYCLOAK_REQUEST_TIMEOUT_MS: "10",
  IDAMBOX_KEYCLOAK_SYNC_ATTEMPT_MS: "100", IDAMBOX_KEYCLOAK_SYNC_LEASE_MS: "1200",
  IDAMBOX_JOB_POLL_MS: "100", IDAMBOX_JOB_ATTEMPT_MS: "100", IDAMBOX_JOB_LEASE_MS: "1200",
};
const owner = "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c";
const seedUids = ["api::application.application", "api::role.role", "api::idambox-user.idambox-user"] as const;

function compiled<T>(name: string): T {
  return require(path.join(PLATFORM_JOB_BACKEND_DIR, "dist", "src", name)) as T;
}

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`Keycloak bootstrap invariants, lifecycle and restart on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600000,
  }, async suite => {
    const savedEnvironment = { ...process.env };
    const savedFetch = globalThis.fetch;
    process.env.NODE_ENV = "development";
    // No provider or framework transport escapes the isolated runtime.
    globalThis.fetch = async () => { throw new Error("BOOTSTRAP_NETWORK_DISABLED"); };
    let runtime: Awaited<ReturnType<typeof bootPlatformJobRuntime>> | undefined;
    try {
      runtime = await bootPlatformJobRuntime(dialect);
      const activeRuntime = runtime;
      const host = () => activeRuntime.strapi as unknown as Core.Strapi;
      const lifecycle = compiled<typeof import("../src/platform/jobs/lifecycle")>("platform/jobs/lifecycle");
      const app = compiled<{ default: typeof import("../src/index").default }>("index").default;
      const mode = compiled<typeof import("../src/bootstrap/boot-mode")>("bootstrap/boot-mode");
      const originalMode = mode.isAdministrationBoot;
      let administration = false;
      // The process-local flag has no reset API; isolate this suite's successive boot modes.
      suite.mock.method(mode, "isAdministrationBoot", () => administration);
      const counts = () => Promise.all(seedUids.map(uid => host().documents(uid).count({})));
      const idleRunner = { runOne: async () => ({ status: "idle" as const }) };
      const assertNoWorker = async () => {
        assert.equal(lifecycle.startJobWorker(host(), provisioning, { runner: idleRunner }), true);
        await lifecycle.stopJobWorker(host());
      };
      const layout = jobDatabaseLayout(host());
      const query = () => host().db.getConnection(layout.table);
      const create = (key: string, identity = false) => host().documents(JOB_UID).create({ data: {
        application: "iam", type: identity ? "keycloak-sync" : "bootstrap-fixture", dedupeKey: key,
        scopedDedupeKey: scopedJobDedupeKey("iam", identity ? "keycloak-sync" : "bootstrap-fixture", key),
        payload: {}, payloadVersion: 1, status: "pending", attempts: 0, maxAttempts: 2, generation: 1,
        nextAttemptAt: "2099-01-01T00:00:00.000Z",
      } });

      for (const admin of [false, true]) {
        await suite.test(`${admin ? "administration" : "normal"} boot refuses job and identity corruption before seeds or workers`, async () => {
          administration = admin;
          if (admin) { mode.markAdministrationBoot(); assert.equal(originalMode(), true); }
          Object.assign(process.env, provisioning, { IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_IAM: "true" });
          const before = await counts();
          assert.deepEqual(before, [0, 0, 0]);
          for (const identity of [false, true]) {
            const row = await create(identity ? "invalid-identity" : "invalid-job", identity);
            if (!identity) await query().where(layout.columns.id, row.id).update({ [layout.columns.generation]: 0 });
            const snapshot = await query().where(layout.columns.id, row.id).first();
            await assert.rejects(app.bootstrap({ strapi: host() }), identity ? /IAM_DATABASE_JOB_USER_MISMATCH/ : /JOB_INVALID_RECORD/);
            assert.deepEqual(await counts(), before);
            assert.deepEqual(await query().where(layout.columns.id, row.id).first(), snapshot);
            await assertNoWorker();
            await query().where(layout.columns.id, row.id).delete();
          }
          process.env.IDAMBOX_SEED_CORE = "false"; process.env.IDAMBOX_SEED_IAM = "false";
        });
      }

      await suite.test("eligible administration boot retains invariants and registers no worker", async () => {
        administration = true;
        mode.markAdministrationBoot();
        assert.equal(originalMode(), true);
        Object.assign(process.env, provisioning, { IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_IAM: "true" });
        await app.bootstrap({ strapi: host() });
        assert.deepEqual(await counts(), [0, 0, 0]);
        await assertNoWorker();
        process.env.IDAMBOX_SEED_CORE = "false"; process.env.IDAMBOX_SEED_IAM = "false";
      });

      await suite.test("eligible normal boot starts one worker and destroy drains it once", async () => {
        administration = false;
        Object.assign(process.env, provisioning);
        await activeRuntime.restart();
        const instance = host();
        assert.equal(lifecycle.startJobWorker(instance, provisioning, { runner: idleRunner }), false);
        let stops = 0;
        const stop = lifecycle.stopJobWorker;
        const spy = suite.mock.method(lifecycle, "stopJobWorker", async (strapi: Core.Strapi) => { stops++; await stop(strapi); });
        try {
          await app.destroy({ strapi: instance });
          assert.equal(stops, 1);
          await stop(instance);
          assert.equal(lifecycle.startJobWorker(instance, provisioning, { runner: idleRunner }), true);
          await stop(instance);
        } finally { spy.mock.restore(); await stop(instance); }
      });

      await suite.test("reboot recovers expired work, exhausts final attempts and preserves a live foreign lease", async () => {
        const expired = await create("expired");
        const final = await create("final");
        const live = await create("live");
        for (const row of [expired, final, live]) {
          const expiry = new Date(row.id === live.id ? "2099-01-01T00:00:00.000Z" : "2000-01-01T00:00:00.000Z");
          await query().where(layout.columns.id, row.id).update({
          [layout.columns.status]: "processing", [layout.columns.attempts]: row.id === final.id ? 2 : 1,
          [layout.columns.leaseOwner]: owner,
          [layout.columns.leaseExpiresAt]: dialect === "sqlite" ? expiry.getTime() : expiry.toISOString(),
          });
        }
        const liveBefore = await query().where(layout.columns.id, live.id).first();
        // Restart loads the real application bootstrap in administration mode, retaining its invariant checks.
        administration = true;
        await activeRuntime.restart();
        await assertNoWorker();
        const store = createJobStore(host());
        const claimed = await store.claim(1200);
        assert.equal(claimed?.status, "claimed");
        if (claimed?.status !== "claimed") assert.fail("expired work must be recovered");
        assert.equal(claimed.job.id, expired.id);
        assert.equal(claimed.job.generation, 2);
        assert.equal(claimed.job.attempts, 2);
        assert.notEqual(claimed.job.leaseOwner, owner);
        assert.deepEqual(await store.claim(1200), { status: "exhausted", id: final.id });
        const exhausted = await query().where(layout.columns.id, final.id).first();
        assert.equal(exhausted[layout.columns.status], "dead-letter");
        assert.equal(exhausted[layout.columns.leaseOwner], null);
        assert.ok(exhausted[layout.columns.completedAt]);
        assert.deepEqual(await query().where(layout.columns.id, live.id).first(), liveBefore);
        assert.equal(await store.claim(1200), null);
      });
    } finally {
      try { await runtime?.close(); }
      finally {
        suite.mock.restoreAll();
        globalThis.fetch = savedFetch;
        for (const key of Object.keys(process.env)) if (!(key in savedEnvironment)) delete process.env[key];
        Object.assign(process.env, savedEnvironment);
      }
    }
  });
}
