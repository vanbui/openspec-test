import { randomBytes } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";

/*
 * A disposable database for an LMS Phase 1 boot test: SQLite under `.tmp/<label>/` by default, or, when the
 * PostgreSQL gate is configured, a freshly created and owned schema in the disposable `iam_pg_gate` database that is
 * dropped afterwards. The PostgreSQL gate needs IAM_PG_GATE_USER, IAM_PG_GATE_PASSWORD, IAM_PG_GATE_DB (an
 * `iam_pg_gate*` name) and LMS_PG_GATE_DISPOSABLE_DATABASE equal to IAM_PG_GATE_DB, on 127.0.0.1:15432
 * (docker compose profile `iam-pg-gate`). Without them the test runs on SQLite only, and PostgreSQL evidence is missing.
 */

export type DisposableDatabase = {
  dialect: "sqlite" | "postgres";
  environment: Record<string, string>;
  cleanup: () => Promise<void>;
};

function postgresTarget(env: NodeJS.ProcessEnv) {
  const database = env.IAM_PG_GATE_DB;
  if (!database || !env.IAM_PG_GATE_USER || !env.IAM_PG_GATE_PASSWORD) return null;
  if (!/^iam_pg_gate(?:_[a-z0-9_]+)?$/.test(database) || env.LMS_PG_GATE_DISPOSABLE_DATABASE !== database) {
    throw new Error("LMS_PG_GATE_DISPOSABLE_DATABASE must confirm the disposable iam_pg_gate database");
  }
  return { host: "127.0.0.1", port: 15432, database, user: env.IAM_PG_GATE_USER, password: env.IAM_PG_GATE_PASSWORD };
}

export function postgresGateConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return postgresTarget(env) !== null;
}

export async function createDisposableDatabase(appDir: string, label: string, env: NodeJS.ProcessEnv = process.env): Promise<DisposableDatabase> {
  if (!/^[a-z0-9_]{1,24}$/.test(label)) throw new Error("Disposable database label must be short snake case");
  const target = postgresTarget(env);
  if (!target) {
    const directory = path.resolve(appDir, ".tmp", `lms-${label.replace(/_/g, "-")}`);
    await mkdir(directory, { recursive: true });
    const filename = path.join(directory, `${label}-${process.pid}-${randomBytes(4).toString("hex")}.sqlite`);
    return {
      dialect: "sqlite",
      // Strapi's SQLite config resolves this from the app root, so keep it relative.
      environment: { DATABASE_CLIENT: "sqlite", DATABASE_FILENAME: path.relative(appDir, filename) },
      cleanup: async () => { await rm(filename, { force: true }); },
    };
  }
  type PgClient = { connect: () => Promise<void>; query: (sql: string) => Promise<unknown>; end: () => Promise<void> };
  const { Client } = require("pg") as { Client: new (options: Record<string, unknown>) => PgClient };
  const schema = `lms_${label}_${randomBytes(8).toString("hex")}`;
  const client = new Client({ ...target, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
  } catch (error) {
    await client.end();
    throw error;
  }
  return {
    dialect: "postgres",
    environment: {
      DATABASE_CLIENT: "postgres", DATABASE_HOST: target.host, DATABASE_PORT: String(target.port), DATABASE_NAME: target.database,
      DATABASE_USERNAME: target.user, DATABASE_PASSWORD: target.password, DATABASE_SCHEMA: schema, DATABASE_SSL: "false",
      DATABASE_POOL_MIN: "0", DATABASE_POOL_MAX: "10",
    },
    cleanup: async () => {
      try {
        await client.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await client.end();
      }
    },
  };
}

const BOOT_VARIABLES = [
  "APP_KEYS", "ADMIN_JWT_SECRET", "API_TOKEN_SALT", "TRANSFER_TOKEN_SALT", "ENCRYPTION_KEY", "JWT_SECRET",
  "DATABASE_CLIENT", "DATABASE_FILENAME", "DATABASE_URL", "DATABASE_HOST", "DATABASE_PORT", "DATABASE_NAME", "DATABASE_USERNAME",
  "DATABASE_PASSWORD", "DATABASE_SCHEMA", "DATABASE_SSL", "DATABASE_POOL_MIN", "DATABASE_POOL_MAX",
  "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CSRM_UAT", "IDAMBOX_SEED_CORE", "IDAMBOX_SEED_IAM", "IDAMBOX_SEED_LMS", "IDAMBOX_SEED_LMS_UAT",
  "STRAPI_DISABLE_UPDATE_NOTIFICATION", "STRAPI_ADMIN_AUTO_OPEN",
  "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION",
] as const;

/**
 * Strapi's cron jobs live in node-schedule's process-wide registry and can outlive the instance that scheduled them; a
 * job firing after its instance is destroyed crashes the test process on the missing global `strapi`. Cancel them all.
 */
export function cancelScheduledJobs(): void {
  const core = require.resolve("@strapi/core", { paths: [require.resolve("@strapi/strapi")] });
  const schedule = require(require.resolve("node-schedule", { paths: [core] })) as { scheduledJobs: Record<string, { cancel: () => void }> };
  for (const job of Object.values(schedule.scheduledJobs)) job.cancel();
}

type PoolHost = { db?: { connection?: { client?: { pool?: { numUsed: () => number; numPendingAcquires: () => number } } } } };

/*
 * Strapi emits each document event from a post-commit callback that nothing awaits, and a create or update event first
 * reloads its entry with a deep populate. Destroying an instance moments after a seeded boot can close the pool under
 * those reloads; on PostgreSQL the stranded query then fails 60 s later as an unhandled KnexTimeoutError. Wait until the
 * pool has stayed idle for a few ticks (bounded) before destroying.
 */
async function settleDatabaseWork(instance: unknown): Promise<void> {
  const pool = (instance as PoolHost | undefined)?.db?.connection?.client?.pool;
  if (!pool) return;
  const deadline = Date.now() + 10_000;
  let idleTicks = 0;
  while (idleTicks < 3 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    idleTicks = pool.numUsed() === 0 && pool.numPendingAcquires() === 0 ? idleTicks + 1 : 0;
  }
}

export type BootedStrapi<T> = {
  strapi: T;
  dialect: DisposableDatabase["dialect"];
  /** Destroy this instance and boot again on the same database; a refused boot rejects and leaves none running. */
  restart: () => Promise<T>;
  close: () => Promise<void>;
};

/**
 * Boot the backend once on a disposable database with seeds off unless `environment` turns them on. Restores every
 * variable it set and removes the database on close.
 */
export async function bootDisposableStrapi<T extends { destroy: () => Promise<void> }>(appDir: string, label: string,
  environment: Record<string, string> = {}, options: { database?: DisposableDatabase } = {}): Promise<BootedStrapi<T>> {
  const prior = new Map(BOOT_VARIABLES.map((name) => [name, process.env[name]] as const));
  const restore = () => {
    for (const [name, value] of prior) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
  // A supplied database outlives this boot; the caller cleans it up.
  const owned = !options.database;
  const database = options.database ?? await createDisposableDatabase(appDir, label);
  const cleanupDatabase = async () => { if (owned) await database.cleanup(); };
  for (const name of BOOT_VARIABLES) delete process.env[name];
  Object.assign(process.env, {
    APP_KEYS: `${label}-1,${label}-2`, ADMIN_JWT_SECRET: `${label}-admin`, API_TOKEN_SALT: `${label}-api`,
    TRANSFER_TOKEN_SALT: `${label}-transfer`, ENCRYPTION_KEY: `${label}-encryption`, JWT_SECRET: `${label}-jwt`,
    // Set, never left unset: dotenv fills an unset seed flag from the developer .env.
    IDAMBOX_SEED_CSRM: "false", IDAMBOX_SEED_CSRM_UAT: "false", IDAMBOX_SEED_CORE: "false", IDAMBOX_SEED_IAM: "false",
    IDAMBOX_SEED_LMS: "false", IDAMBOX_SEED_LMS_UAT: "false",
    STRAPI_DISABLE_UPDATE_NOTIFICATION: "true", STRAPI_ADMIN_AUTO_OPEN: "false",
    // Tests never reach Keycloak, whatever the developer .env enables.
    IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "false",
    ...database.environment, ...environment,
  });
  const strapiPackage = require("@strapi/strapi") as {
    compileStrapi: (options: { appDir: string }) => Promise<{ appDir: string; distDir: string }>;
    createStrapi: (options: { appDir: string; distDir: string }) => { load: () => Promise<T> };
  };
  const compiled = await strapiPackage.compileStrapi({ appDir });
  const load = async () => {
    const created = strapiPackage.createStrapi(compiled) as unknown as {
      load: () => Promise<T>; destroy?: () => Promise<void>; cron?: { add: (tasks: Record<string, unknown>) => unknown };
    };
    // On a fresh database the upload plugin schedules its metrics job 15 s after boot, so a seeded boot outlives it and
    // its rejected promise reaches a destroyed instance. Test boots never send metrics: drop that one job.
    const cron = created.cron;
    if (cron) {
      const add = cron.add.bind(cron);
      cron.add = (tasks) => add(Object.fromEntries(Object.entries(tasks).filter(([name]) => name !== "uploadWeekly")));
    }
    try {
      const instance = await created.load();
      (instance as unknown as { cron?: { destroy?: () => void } }).cron?.destroy?.();
      cancelScheduledJobs();
      return instance;
    } catch (error) {
      // A refused boot still holds its database connection; release it so the test process can exit.
      await created.destroy?.().catch(() => undefined);
      cancelScheduledJobs();
      throw error;
    }
  };
  let strapi: T | undefined;
  try {
    strapi = await load();
  } catch (error) {
    await cleanupDatabase().catch(() => undefined);
    restore();
    throw error;
  }
  const booted: BootedStrapi<T> = {
    strapi,
    dialect: database.dialect,
    restart: async () => {
      await settleDatabaseWork(strapi);
      await strapi?.destroy();
      cancelScheduledJobs();
      strapi = undefined;
      strapi = await load();
      booted.strapi = strapi;
      return strapi;
    },
    close: async () => {
      try {
        await settleDatabaseWork(strapi);
        await strapi?.destroy();
        cancelScheduledJobs();
      } finally {
        await cleanupDatabase();
        restore();
      }
    },
  };
  return booted;
}
