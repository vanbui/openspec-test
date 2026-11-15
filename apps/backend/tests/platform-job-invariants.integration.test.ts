import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { Database } from "@strapi/database";
import { assertJobDatabaseInvariants, ensureJobDatabaseInvariants, jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { JOB_UID, JOB_INTEGER_MAX, scopedJobDedupeKey } from "../src/platform/jobs/contracts";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { bootPlatformJobRuntime, PLATFORM_JOB_BACKEND_DIR } from "./helpers/platform-job-runtime";

const USER_UID = "api::idambox-user.idambox-user";
const timestamp = "2099-01-01T00:00:00.000Z";
const leaseOwner = "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c";
function fixture(dedupeKey: string, application = "iam", type = "invariant-fixture") {
  return { application, type, dedupeKey, scopedDedupeKey: scopedJobDedupeKey(application, type, dedupeKey),
    payload: {}, payloadVersion: 1, status: "pending" as const, attempts: 0, maxAttempts: 10,
    generation: 1, nextAttemptAt: timestamp };
}

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`job boot invariants fail closed and enforce physical indexes on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600_000,
  }, async (suite) => {
    const runtime = await bootPlatformJobRuntime(dialect);
    // The helper's narrow schema-probe interface intentionally omits the real database metadata API.
    const host = () => runtime.strapi as unknown as Core.Strapi;
    const layout = jobDatabaseLayout(host());
    const query = (table = layout.table) => host().db.getConnection(table);
    const data = (values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).map(([key, value]) => {
      const column = layout.columns[key as keyof typeof layout.columns];
      assert.ok(column, "fixture must use a metadata-resolved attribute");
      return [column, value];
    }));
    const create = (key: string, application = "iam", type = "invariant-fixture") => runtime.strapi.documents(JOB_UID)
      .create({ data: fixture(key, application, type) });
    const clear = async () => { await query(layout.link.name).delete(); await query().delete(); };
    async function dropScopedIndexes() {
      for (const index of await host().db.dialect.schemaInspector.getIndexes(layout.table)) {
        if (index.type === "unique" && index.columns.length === 1 && index.columns[0] === layout.columns.scopedDedupeKey) {
          await host().db.getSchemaConnection().alterTable(layout.table, (table) => table.dropUnique(index.columns, index.name));
        }
      }
    }
    try {
      await suite.test("every approved index is present, and unrelated application/type pairs coexist", async () => {
        await assertJobDatabaseInvariants(host());
        await create("shared", "iam", "invariant-fixture");
        await create("shared", "lms", "independent");
        await create("shared", "iam", "independent");
        await ensureJobDatabaseInvariants(host());
        assert.equal((await query()).length, 3);
        await assert.rejects(create("shared"), /unique|duplicate/i);
        await clear();
      });

      await suite.test("independent boot connections concurrently restore an absent index", async () => {
        const due = layout.indexes[2];
        await host().db.getSchemaConnection().alterTable(due.table, (table) => table.dropIndex(due.columns, due.name));
        await assert.rejects(assertJobDatabaseInvariants(host()), /JOB_DATABASE_INDEX_MISSING/);
        const peer = new Database({ ...host().db.config, connection: { ...host().db.config.connection } });
        peer.metadata = host().db.metadata;
        // Both instances reach CREATE after observing the absent index, using separate pools.
        let arrived = 0;
        let release!: () => void;
        const barrier = new Promise<void>((resolve) => { release = resolve; });
        const originals = [host().db, peer].map((db) => db.getSchemaConnection);
        for (const db of [host().db, peer]) {
          const original = db.getSchemaConnection.bind(db);
          db.getSchemaConnection = (...args) => {
            const schema = original(...args);
            const alter = schema.alterTable.bind(schema);
            schema.alterTable = ((...alterArgs: Parameters<typeof alter>) => {
              const run = async () => {
                if (++arrived === 2) release();
                await barrier;
                return alter(...alterArgs);
              };
              return run();
            }) as typeof schema.alterTable;
            return schema;
          };
        }
        try {
          await Promise.all([ensureJobDatabaseInvariants(host()), ensureJobDatabaseInvariants({ db: peer })]);
          assert.equal(arrived, 2);
          await assertJobDatabaseInvariants({ db: peer });
        } finally {
          [host().db, peer].forEach((db, index) => { db.getSchemaConnection = originals[index]; });
          await peer.destroy();
        }
      });

      await suite.test("a same-named index on different columns is fatal", async () => {
        const due = layout.indexes[2];
        await host().db.getSchemaConnection().alterTable(due.table, (table) => table.dropIndex(due.columns, due.name));
        await host().db.getSchemaConnection().alterTable(due.table, (table) => table.index([layout.columns.type], due.name));
        try { await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_DATABASE_INDEX_CONFLICT/); }
        finally {
          await host().db.getSchemaConnection().alterTable(due.table, (table) => table.dropIndex([layout.columns.type], due.name));
          await ensureJobDatabaseInvariants(host());
        }
      });

      await suite.test("pre-existing duplicate scoped tuples are preserved and refused", async () => {
        const first = await create("duplicate");
        const second = await create("other");
        await dropScopedIndexes();
        await query().where(layout.columns.id, second.id).update(data({ dedupeKey: "duplicate", scopedDedupeKey: "0".repeat(64) }));
        const before = await query().orderBy(layout.columns.id);
        await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_DATABASE_DUPLICATE_SCOPED_TUPLE/);
        assert.deepEqual(await query().orderBy(layout.columns.id), before);
        await query().where(layout.columns.id, second.id).update(data({ scopedDedupeKey: fixture("duplicate").scopedDedupeKey }));
        await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_DATABASE_DUPLICATE_SCOPED_KEY/);
        assert.equal((await query().whereIn(layout.columns.id, [first.id, second.id])).length, 2);
        await clear();
        await ensureJobDatabaseInvariants(host());
      });

      await suite.test("a shared stored digest for different raw tuples is refused as a collision", async () => {
        const first = await create("collision-one");
        const second = await create("collision-two");
        await dropScopedIndexes();
        await query().where(layout.columns.id, second.id).update(data({ scopedDedupeKey: fixture("collision-one").scopedDedupeKey }));
        const before = await query().whereIn(layout.columns.id, [first.id, second.id]).orderBy(layout.columns.id);
        await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_DATABASE_DUPLICATE_SCOPED_KEY/);
        assert.deepEqual(await query().whereIn(layout.columns.id, [first.id, second.id]).orderBy(layout.columns.id), before);
        await clear();
        await ensureJobDatabaseInvariants(host());
      });

      for (const [name, changes] of Object.entries({
        "wrong stored hash": { scopedDedupeKey: "f".repeat(64) },
        "unknown application": { application: "unknown" },
        "incoherent processing lease": { status: "processing", leaseOwner, leaseExpiresAt: null },
        "pending lease": { leaseOwner }, "pending completion": { completedAt: timestamp },
        "terminal without completion": { status: "completed" },
        "terminal with lease": { status: "cancelled", completedAt: timestamp, leaseOwner },
        "attempts beyond maximum": { attempts: 11 }, "pending exhaustion": { attempts: 10 },
        "maximum beyond bound": { maxAttempts: 101 }, "negative attempts": { attempts: -1 },
        "zero generation": { generation: 0 }, "zero payload version": { payloadVersion: 0 },
        "early dead-letter": { status: "dead-letter", completedAt: timestamp, attempts: 9 },
        "user key without link": { userDocumentId: "missing" },
      })) {
        await suite.test(`persisted ${name} refuses boot validation without repair`, async () => {
          const row = await create("corrupt");
          await query().where(layout.columns.id, row.id).update(data(changes));
          const before = await query().where(layout.columns.id, row.id).first();
          await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_(INVALID_RECORD|SCOPED_DEDUPE_KEY_MISMATCH|DATABASE_USER_MISMATCH)/);
          assert.deepEqual(await query().where(layout.columns.id, row.id).first(), before);
          await clear();
        });
      }
      if (dialect === "sqlite") {
        await suite.test("database integer overflow and malformed dates fail closed", async () => {
          for (const changes of [{ generation: JOB_INTEGER_MAX + 1 }, { nextAttemptAt: "invalid" }]) {
            const row = await create("bounds");
            await query().where(layout.columns.id, row.id).update(data(changes));
            await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_INVALID_RECORD/);
            await clear();
          }
        });
      } else {
        await suite.test("PostgreSQL physically refuses generation overflow and malformed dates", async () => {
          const row = await create("bounds");
          await assert.rejects(query().where(layout.columns.id, row.id).update(data({ generation: JOB_INTEGER_MAX + 1 })));
          await assert.rejects(query().where(layout.columns.id, row.id).update(data({ nextAttemptAt: "invalid" })));
          await clear();
        });
      }

      await suite.test("many jobs may link one user; missing, mismatched and multiple links refuse", async () => {
        const user = await runtime.strapi.documents(USER_UID).create({ data: {
          username: "job-invariants", email: "job-invariants@example.test", displayName: "Job Invariants", accountStatus: "inactive",
        } });
        const other = await runtime.strapi.documents(USER_UID).create({ data: {
          username: "job-other", email: "job-other@example.test", displayName: "Job Other", accountStatus: "inactive",
        } });
        const storedUser = await runtime.strapi.db.query(USER_UID).findOne({ where: { documentId: user.documentId } });
        const storedOther = await runtime.strapi.db.query(USER_UID).findOne({ where: { documentId: other.documentId } });
        assert.ok(storedUser); assert.ok(storedOther);
        for (const key of ["user-one", "user-two"]) {
          await runtime.strapi.documents(JOB_UID).create({ data: {
            ...fixture(key), userDocumentId: user.documentId, idamboxUser: user.documentId,
          } });
        }
        await assertJobDatabaseInvariants(host());
        const first = await query().orderBy(layout.columns.id).first();
        assert.ok(first);
        const id = first[layout.columns.id] as number;
        const links = () => query(layout.link.name).where(layout.link.joinColumn.name, id);
        await query().where(layout.columns.id, id).update(data({ userDocumentId: other.documentId }));
        await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_DATABASE_USER_MISMATCH/);
        await query().where(layout.columns.id, id).update(data({ userDocumentId: null }));
        await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_DATABASE_USER_MISMATCH/);
        await query().where(layout.columns.id, id).update(data({ userDocumentId: user.documentId }));
        const original = await links().first();
        await links().delete();
        await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_DATABASE_USER_MISMATCH/);
        await query(layout.link.name).insert(original);
        const ownership = layout.indexes[1];
        for (const index of await host().db.dialect.schemaInspector.getIndexes(ownership.table)) {
          if (index.type === "unique" && index.columns.length === 1 && index.columns[0] === ownership.columns[0]) {
            await host().db.getSchemaConnection().alterTable(ownership.table, (table) => table.dropUnique(index.columns, index.name));
          }
        }
        await query(layout.link.name).insert({ [layout.link.joinColumn.name]: id, [layout.link.inverseJoinColumn.name]: storedOther.id });
        await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_DATABASE_USER_MISMATCH/);
        assert.equal((await links()).length, 2, "neither binding is chosen or repaired");
        await clear();
        await ensureJobDatabaseInvariants(host());
      });

      await suite.test("a nonpositive physical identifier cannot escape paged validation", async () => {
        const row = await create("invalid-id");
        await query().where(layout.columns.id, row.id).update(data({ id: 0 }));
        const before = await query();
        await assert.rejects(ensureJobDatabaseInvariants(host()), /JOB_INVALID_RECORD/);
        assert.deepEqual(await query(), before);
        await clear();
      });

      await suite.test("ordinary restart retains coherent jobs and restores required indexes", async () => {
        await create("restart");
        const due = layout.indexes[2];
        await host().db.getSchemaConnection().alterTable(due.table, (table) => table.dropIndex(due.columns, due.name));
        await runtime.restart();
        await assertJobDatabaseInvariants(host());
        assert.equal((await query()).length, 1);
        await clear();
      });

      await suite.test("administration boot also refuses a wrong stored hash before seeds or workers", async () => {
        const row = await create("bad-restart");
        await query().where(layout.columns.id, row.id).update(data({ scopedDedupeKey: "0".repeat(64) }));
        // Strapi compiles a separate CommonJS copy; mark the copy the actual boot imports.
        const mode = require(path.join(PLATFORM_JOB_BACKEND_DIR, "dist/src/bootstrap/boot-mode.js")) as { isAdministrationBoot: () => boolean };
        const original = mode.isAdministrationBoot;
        mode.isAdministrationBoot = () => true;
        try { await assert.rejects(runtime.restart(), /JOB_SCOPED_DEDUPE_KEY_MISMATCH/); }
        finally { mode.isAdministrationBoot = original; }
      });
    } finally { await runtime.close(); }
  });
}
