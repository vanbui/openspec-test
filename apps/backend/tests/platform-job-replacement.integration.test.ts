import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import knex, { type Knex } from "knex";
import type { Core } from "@strapi/strapi";
import { assertJobRecord, JOB_UID } from "../src/platform/jobs/contracts";
import { jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { enqueueDeactivation } from "../src/iam/keycloak-sync/outbox";
import { createIamJobRegistry } from "../src/iam/keycloak-sync/job-handler";
import { withIdentityUserLock } from "../src/iam/identity/user-lock";
import { collectApiRoutes } from "../src/platform/application-config";
import { bootPlatformJobRuntime, PLATFORM_JOB_BACKEND_DIR } from "./helpers/platform-job-runtime";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";

const USER = "api::idambox-user.idambox-user";
const removedUid = "api::keycloak-sync-outbox.keycloak-sync-outbox";

test("replacement has one generic dispatch authority and no old content-type directory", async () => {
  await assert.rejects(access(path.join(PLATFORM_JOB_BACKEND_DIR, "src/api/keycloak-sync-outbox")));
  const boot = await readFile(path.join(PLATFORM_JOB_BACKEND_DIR, "src/index.ts"), "utf8");
  assert.equal((boot.match(/startJobWorker\(strapi/g) ?? []).length, 1);
  assert.equal(/startKeycloakSyncWorker/.test(boot), false);
  for (const file of ["iam/keycloak-sync/outbox.ts", "iam/keycloak-sync/worker.ts", "iam/keycloak-sync/job-handler.ts",
    "iam/identity/database-invariants.ts", "iam/identity/register-identity-writes.ts", "iam/identity/user-lock.ts"]) {
    const source = await readFile(path.join(PLATFORM_JOB_BACKEND_DIR, "src", file), "utf8");
    assert.equal(source.includes(removedUid), false, file);
    assert.equal(source.includes("keycloak_sync_outboxes"), false, file);
  }
});

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`fresh ${dialect} uses only jobs for identity intent, with private routes and replay/cancellation intact`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600_000,
  }, async () => {
    const runtime = await bootPlatformJobRuntime(dialect);
    const strapi = runtime.strapi as unknown as Core.Strapi;
    try {
      assert.equal(Object.prototype.hasOwnProperty.call(strapi.contentTypes, removedUid), false);
      assert.equal(await strapi.db.connection.schema.hasTable("keycloak_sync_outboxes"), false);
      assert.ok(strapi.contentTypes[JOB_UID]);
      const routes = collectApiRoutes((strapi as unknown as { apis: Parameters<typeof collectApiRoutes>[0] }).apis);
      assert.equal(routes.some((route) => /idambox-job|keycloak-sync-outbox/.test(JSON.stringify(route))), false);
      const registry = createIamJobRegistry(strapi, { IDAMBOX_KEYCLOAK_PROVISIONING: "false" });
      assert.equal(registry.size, 1);
      assert.equal(registry.resolve("iam", "keycloak-sync")?.eligible(), false);

      const layout = jobDatabaseLayout(strapi);
      assert.equal(Number((await strapi.db.getConnection(layout.table).count({ count: "*" }).first())?.count), 0);
      const queries: string[] = [];
      const observe = (query: { sql: string }) => { queries.push(query.sql); };
      strapi.db.connection.on("query", observe);
      try { await withIdentityUserLock(strapi, undefined, async () => {}); }
      finally { strapi.db.connection.off("query", observe); }
      if (dialect === "sqlite") assert.ok(queries.some((sql) => sql.includes(layout.table) && /update/i.test(sql) && /1 = 0/.test(sql)));
      assert.equal(queries.some((sql) => /update.+idambox_users/i.test(sql)), false);

      const user = await strapi.documents(USER).create({ data: {
        username: "job-replacement", email: "job-replacement@example.test", displayName: "Job Replacement", accountStatus: "active", protected: false, grantsGeneration: 0,
      } });
      await strapi.documents(USER).update({ documentId: user.documentId, data: { accountStatus: "inactive" } });
      const work = () => strapi.documents(JOB_UID).findFirst({ filters: {
        application: "iam", type: "keycloak-sync", dedupeKey: user.documentId,
      }, populate: { idamboxUser: true } });
      const pending = await work(); assert.ok(pending);
      const inactive = await strapi.documents(USER).findOne({ documentId: user.documentId }); assert.ok(inactive);
      assert.equal(pending.userDocumentId, user.documentId);
      assert.equal(pending.idamboxUser?.documentId, user.documentId);
      assert.deepEqual(pending.payload, { operation: "disableAndEndSessions", externalSubject: null,
        userDocumentId: user.documentId, generation: inactive.grantsGeneration });
      assert.equal(pending.payloadVersion, 1); assert.equal(pending.status, "pending");
      const nextAttemptAt = "2099-01-01T00:00:00.000Z";
      await strapi.documents(JOB_UID).update({ documentId: pending.documentId, data: { attempts: 3, nextAttemptAt } });
      await strapi.documents(USER).update({ documentId: user.documentId, data: { accountStatus: "inactive" } });
      const replay = await work(); assert.ok(replay);
      assert.equal(replay.id, pending.id); assert.equal(replay.attempts, 3);
      assert.equal(new Date(replay.nextAttemptAt!).toISOString(), nextAttemptAt);
      assert.equal(replay.generation, pending.generation);
      await strapi.documents(USER).update({ documentId: user.documentId, data: { accountStatus: "active" } });
      const cancelled = await work(); assert.ok(cancelled);
      assert.equal(cancelled.status, "cancelled"); assert.equal(cancelled.attempts, 3);
      assert.ok(cancelled.completedAt); assert.equal(cancelled.leaseOwner ?? null, null);
      assert.equal(await strapi.documents(JOB_UID).count({ filters: { userDocumentId: user.documentId } }), 1);
    } finally { await runtime.close(); }
  });
}

// Compile SQL without a connection; database rollback itself remains an engine-gate proof.
test("identity enqueue boundary preserves guarded create/update failures and overflow codes", async () => {
  const user = { documentId: "replacement-user", accountStatus: "inactive", externalSubject: null, grantsGeneration: 1 };
  const payload = { operation: "disableAndEndSessions", externalSubject: null, userDocumentId: user.documentId, generation: 1 };
  const fields = ["id", "documentId", "application", "type", "dedupeKey", "scopedDedupeKey", "payload", "payloadVersion", "status",
    "attempts", "maxAttempts", "generation", "nextAttemptAt", "leaseOwner", "leaseExpiresAt", "completedAt", "lastErrorCode", "userDocumentId"];
  const attributes = { ...Object.fromEntries(fields.map(field => [field, { columnName: field }])),
    idamboxUser: { type: "relation", joinTable: { name: "job_user_links", joinColumn: { name: "job_id" },
      inverseJoinColumn: { name: "user_id" } } } };
  const connection = knex({ client: "pg" });
  const statements: string[] = [];
  Object.assign(connection.client, { runner: (builder: { toSQL(): { sql: string } }) => ({ run: async () => {
    const { sql } = builder.toSQL(); statements.push(sql);
    return sql.includes('as "now"') ? { now: new Date("2026-10-24T00:00:00.000Z") } : [];
  } }) });
  let row: Record<string, unknown> | null = null;
  const calls: Array<{ action: string; data: Record<string, unknown> }> = [];
  const failure = new Error("TEST_QUEUE_FAILURE");
  const persist = (action: string, data: Record<string, unknown>): never => { calls.push({ action, data }); throw failure; };
  const strapi = { db: { dialect: { client: "postgres" }, inTransaction: () => true,
    metadata: { get: () => ({ tableName: "jobs", attributes }) } },
    documents: (uid: string) => uid === USER ? { findOne: async () => user } : {
      findFirst: async () => row,
      create: async ({ data }: { data: Record<string, unknown> }) => persist("create", data),
      update: async ({ data }: { data: Record<string, unknown> }) => persist("update", data),
    },
  } as unknown as Core.Strapi;
  try {
    await assert.rejects(enqueueDeactivation(strapi, connection as unknown as Knex.Transaction, user, true), error => error === failure);
    assert.equal(calls[0].action, "create");
    assert.equal(calls[0].data.idamboxUser, user.documentId);
    assertJobRecord(calls[0].data);
    assert.deepEqual(calls[0].data.payload, payload);
    row = { documentId: "existing-job", userDocumentId: user.documentId, idamboxUser: user, payload, generation: 7, maxAttempts: 10 };
    await assert.rejects(enqueueDeactivation(strapi, connection as unknown as Knex.Transaction, user, true), error => error === failure);
    assert.equal(calls[1].action, "update"); assert.equal(calls[1].data.generation, 8);
    assertJobRecord(calls[1].data);
    row.generation = 2147483647;
    await assert.rejects(enqueueDeactivation(strapi, connection as unknown as Knex.Transaction, user, true), /^Error: IAM_OUTBOX_GENERATION_OVERFLOW$/);
    assert.equal(calls.length, 2, "overflow must refuse before persistence");
    assert.ok(statements.some(sql => /for update/.test(sql)), "existing work must be locked before replacement");
  } finally { await connection.destroy(); }
});
