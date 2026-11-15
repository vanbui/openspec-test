import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { ROLE_REFUSALS } from "../src/platform/register-role-invariants";
import {
  barrier,
  createGateDatabase,
  GateConfigurationError,
  probeGate,
  readRunningService,
  resolveGate,
  withDeadline,
} from "./helpers/lms-birthright-postgres-gate";
import { bootDisposableStrapi, type DisposableDatabase } from "./helpers/lms-disposable-database";

/*
 * Plan 01-05i (record 3): on PostgreSQL, with two independent connections, at most one birthright Role per Application
 * whatever the interleaving, the loser gets IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT and nothing of it remains; the physical
 * indexes exist; a duplicate or drifted key refuses the boot on fresh and restarted state. Without a reachable
 * iam_pg_gate the database cases SKIP, which is missing PostgreSQL evidence, never a pass.
 */

type Doc = { id: number; documentId: string; [key: string]: unknown };
type RunningStrapi = {
  documents: (uid: string) => {
    create: (input: { data: Record<string, unknown> }) => Promise<Doc>;
    update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Doc>;
  };
  db: {
    query: (uid: string) => { findMany: (input?: Record<string, unknown>) => Promise<Doc[]>; findOne: (input: Record<string, unknown>) => Promise<Doc | null> };
    transaction: <T>(work: (context: { trx: { raw: (sql: string) => Promise<{ rows: Array<Record<string, unknown>> }> } }) => Promise<T>) => Promise<T>;
    getConnection: (table: string) => any;
    getSchemaConnection: () => any;
    dialect: { client: string; schemaInspector: { getIndexes: (table: string) => Promise<Array<{ type?: string; columns: string[] }>> } };
    metadata: { get: (uid: string) => any };
  };
  destroy: () => Promise<void>;
};

const ROLE = "api::role.role";
const APPLICATION = "api::application.application";
const backendDir = path.resolve(__dirname, "..", "..", "..");
const repositoryRoot = path.resolve(backendDir, "..", "..");

test("gate availability: absent settings without a service SKIP, partial or unsafe settings fail, complete settings resolve", () => {
  const none = () => null;
  assert.deepEqual(resolveGate({}, none).status, "absent");
  assert.throws(() => resolveGate({ IAM_PG_GATE_USER: "gate" }, none), GateConfigurationError);
  assert.throws(() => resolveGate({ IAM_PG_GATE_USER: "gate", IAM_PG_GATE_PASSWORD: "x", IAM_PG_GATE_DB: "midpoint" }, none), GateConfigurationError);
  assert.throws(() => resolveGate({ IAM_PG_GATE_USER: "gate; drop", IAM_PG_GATE_PASSWORD: "x", IAM_PG_GATE_DB: "iam_pg_gate" }, none), GateConfigurationError);
  const configured = resolveGate({ IAM_PG_GATE_USER: "gate", IAM_PG_GATE_PASSWORD: "x", IAM_PG_GATE_DB: "iam_pg_gate" }, none);
  assert.equal(configured.status, "configured");
  assert.deepEqual(configured.status === "configured" && { host: configured.target.host, port: configured.target.port }, { host: "127.0.0.1", port: 15432 });
  const service = resolveGate({}, () => ({ POSTGRES_USER: "gate", POSTGRES_PASSWORD: "x", POSTGRES_DB: "iam_pg_gate" }));
  assert.equal(service.status === "configured" && service.origin, "service");
  assert.throws(() => resolveGate({}, () => ({ POSTGRES_USER: "gate", POSTGRES_DB: "iam_pg_gate" })), GateConfigurationError);
  assert.throws(() => resolveGate({}, () => ({ POSTGRES_USER: "gate", POSTGRES_PASSWORD: "x", POSTGRES_DB: "postgres" })), GateConfigurationError);
});

test("on PostgreSQL one birthright per Application holds under two concurrent connections, and bad persisted keys refuse the boot", async (t) => {
  const resolution = resolveGate(process.env, () => readRunningService(repositoryRoot));
  if (resolution.status === "absent") { t.skip(`PostgreSQL evidence missing: ${resolution.reason}`); return; }
  const probe = await probeGate(resolution.target);
  if (!probe.reachable) { t.skip(`PostgreSQL evidence missing: ${probe.reason}`); return; }
  const gate = resolution.target;

  const owned = await createGateDatabase(gate);
  const database: DisposableDatabase = {
    dialect: "postgres",
    environment: {
      DATABASE_CLIENT: "postgres", DATABASE_HOST: gate.host, DATABASE_PORT: String(gate.port), DATABASE_NAME: owned.database,
      DATABASE_USERNAME: gate.user, DATABASE_PASSWORD: gate.password, DATABASE_SCHEMA: "public", DATABASE_SSL: "false",
      DATABASE_POOL_MIN: "0", DATABASE_POOL_MAX: "10",
    },
    cleanup: async () => undefined,
  };
  try {
    const booted = await withDeadline(600_000, "BOOT", bootDisposableStrapi<RunningStrapi>(backendDir, "birthright_pg",
      { IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CORE: "true" }, { database }));
    try {
      let strapi = booted.strapi;
      assert.equal(strapi.db.dialect.client, "postgres");
      const invariants = require(path.join(backendDir, "dist", "src", "platform", "register-role-invariants"));
      await invariants.assertRoleDatabaseInvariants(strapi);
      const layout = invariants.roleDatabaseLayout(strapi);
      for (const unique of layout.uniqueColumns as Array<{ table: string; column: string }>) {
        const indexes = await strapi.db.dialect.schemaInspector.getIndexes(unique.table);
        assert.ok(indexes.some((index) => index.type === "unique" && index.columns.length === 1 && index.columns[0] === unique.column), `INDEX_MISSING_${unique.table}.${unique.column}`);
      }
      const applications = Object.fromEntries((await strapi.db.query(APPLICATION).findMany()).map((row) => [row.slug as string, row.documentId]));
      const roles = strapi.documents(ROLE);

      /** Two transactions, each on its own pooled connection, reach the barrier before writing. */
      const race = async (writes: Array<() => Promise<Doc>>) => {
        const pids: number[] = [];
        const meet = barrier(writes.length);
        const outcomes = await withDeadline(120_000, "RACE", Promise.allSettled(writes.map((write) => strapi.db.transaction(async ({ trx }) => {
          pids.push(Number((await trx.raw("select pg_backend_pid() as pid")).rows[0].pid));
          await meet();
          return write();
        }))));
        assert.equal(new Set(pids).size, writes.length, "CONNECTIONS_NOT_DISTINCT");
        return outcomes;
      };
      const conflictOnly = (outcomes: PromiseSettledResult<Doc>[]) => {
        assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 1, "NOT_EXACTLY_ONE_WINNER");
        const lost = outcomes.find((outcome) => outcome.status === "rejected") as PromiseRejectedResult;
        assert.match(String(lost.reason?.message ?? lost.reason), new RegExp(ROLE_REFUSALS.conflict));
      };
      const birthrightsOf = async (application: string) =>
        (await strapi.db.query(ROLE).findMany({ where: { birthrightApplicationKey: application } })).map((row) => row.name).sort();

      // 1. Two different Roles become the lms birthright at once.
      conflictOnly(await race([
        () => roles.create({ data: { name: "PG birthright A", application: applications.lms, birthright: true } }),
        () => roles.create({ data: { name: "PG birthright B", application: applications.lms, birthright: true } }),
      ]));
      const lmsBirthrights = await birthrightsOf(applications.lms);
      assert.equal(lmsBirthrights.length, 1);
      assert.equal((await strapi.db.query(ROLE).findMany({ where: { name: { $in: ["PG birthright A", "PG birthright B"] } } })).length, 1, "LOSER_PERSISTED");
      await invariants.assertRoleDatabaseInvariants(strapi);

      // 2. Reassigning a birthright Role into an Application races creating that Application's birthright.
      const compliance = applications["idambox-compliance"];
      const automation = applications["idambox-automation"];
      const mover = await roles.create({ data: { name: "PG mover", application: compliance, birthright: true } });
      conflictOnly(await race([
        () => roles.update({ documentId: mover.documentId, data: { application: automation } }),
        () => roles.create({ data: { name: "PG automation birthright", application: automation, birthright: true } }),
      ]));
      assert.equal((await birthrightsOf(automation)).length, 1);
      const moverNow = await strapi.db.query(ROLE).findOne({ where: { documentId: mover.documentId }, populate: { application: true } });
      assert.equal(moverNow!.birthrightApplicationKey, (moverNow!.application as Doc).documentId, "MOVER_KEY_DRIFTED");
      await invariants.assertRoleDatabaseInvariants(strapi);

      // 3. A drifted key refuses the next boot; repaired, the restarted state boots.
      const probeRole = await strapi.db.query(ROLE).findOne({ where: { name: lmsBirthrights[0] } });
      const keyIndex = (layout.uniqueColumns as Array<{ table: string; column: string; index: string }>).find((unique) => unique.column === layout.roleKey)!;
      await strapi.db.getConnection(layout.roleTable).where(layout.roleId, probeRole!.id).update({ [layout.roleKey]: null });
      await assert.rejects(withDeadline(600_000, "DRIFT_BOOT", booted.restart()), new RegExp(ROLE_REFUSALS.keyMismatch), "DRIFTED_STATE_BOOTED");
      const { Client } = require("pg") as { Client: new (options: Record<string, unknown>) => {
        connect: () => Promise<void>; query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<{ id: number }> }>; end: () => Promise<void> } };
      const direct = new Client({ ...gate, database: owned.database });
      await direct.connect();
      try {
        await direct.query(`UPDATE "${layout.roleTable}" SET "${layout.roleKey}" = $1 WHERE "${layout.roleId}" = $2`, [applications.lms, probeRole!.id]);
        strapi = await withDeadline(600_000, "RESTART", booted.restart());
        await invariants.assertRoleDatabaseInvariants(strapi);
        await booted.close();

        // 4. A duplicate key, preseeded with its unique index dropped, refuses the boot rather than choosing a winner.
        await direct.query(`ALTER TABLE "${keyIndex.table}" DROP CONSTRAINT IF EXISTS "${keyIndex.index}"`);
        await direct.query(`DROP INDEX IF EXISTS "${keyIndex.index}"`);
        const other = await direct.query(`SELECT "${layout.roleId}" AS id FROM "${layout.roleTable}" WHERE "${layout.roleKey}" IS NULL LIMIT 1`);
        await direct.query(`UPDATE "${layout.roleTable}" SET "${layout.roleKey}" = $1 WHERE "${layout.roleId}" = $2`, [applications.lms, other.rows[0].id]);
      } finally {
        await direct.end();
      }
      const duplicate = await withDeadline(600_000, "DUPLICATE_BOOT", bootDisposableStrapi<RunningStrapi>(backendDir, "birthright_pg", {}, { database }))
        .then(async (instance) => { await instance.close(); return "booted"; }, (error: Error) => error.message);
      assert.match(duplicate, new RegExp(ROLE_REFUSALS.conflict), "DUPLICATE_KEY_BOOTED");
    } finally {
      await booted.close().catch(() => undefined);
    }
  } finally {
    await owned.drop();
  }
});
