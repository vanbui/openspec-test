import path from "node:path";
import test, { type TestContext } from "node:test";
import type { Core } from "@strapi/strapi";
import { stopBackgroundJobWorker } from "./background-job-worker";
import { bootDisposableStrapi, createDisposableDatabase, postgresGateConfigured, type DisposableDatabase } from "./lms-disposable-database";

const backendDir = path.resolve(__dirname, "..", "..", "..", "..");
type Options = { dialect?: DisposableDatabase["dialect"]; database?: DisposableDatabase; environment?: Record<string, string>; jobWorker?: boolean };

export function assertLmsPostgresGate(environment: NodeJS.ProcessEnv = process.env): boolean {
  const configured = postgresGateConfigured(environment);
  if (!configured && environment.LMS_PG_GATE_REQUIRED === "true") throw new Error("LMS_PG_GATE_REQUIRED: disposable PostgreSQL gate is not configured");
  return configured;
}

export function bothEngines(label: string, fn: (dialect: DisposableDatabase["dialect"], t: TestContext) => Promise<void>): void {
  test(`${label} on SQLite`, (t) => fn("sqlite", t));
  // Check inside the test so a missing required gate produces a TAP failure, never a skip.
  test(`${label} on PostgreSQL`, async (t) => {
    if (!assertLmsPostgresGate()) { t.skip("Disposable PostgreSQL gate is not configured"); return; }
    await fn("postgres", t);
  });
}

/** Serial test boots only: environment and the process-wide fetch trap live until close. */
export async function bootLmsDomainRuntime(label: string, options: Options = {}) {
  const saved = { ...process.env };
  const originalFetch = globalThis.fetch;
  const restore = () => {
    for (const name of Object.keys(process.env)) if (!(name in saved)) delete process.env[name];
    Object.assign(process.env, saved);
    globalThis.fetch = originalFetch;
  };
  let database: DisposableDatabase | undefined = options.database;
  const owned = !database;
  globalThis.fetch = async () => { throw new Error("LMS_TEST_NETWORK_FORBIDDEN"); };
  try {
    database ??= await createDisposableDatabase(backendDir, label, options.dialect === "postgres" ? process.env : {});
    if (options.dialect && database.dialect !== options.dialect) throw new Error("Requested LMS database is not configured");
    const environment = {
      ENV_PATH: path.join(backendDir, ".tmp", "lms-domain-no-env"),
      IDAMBOX_APP_LMS_ENABLED: "true", IDAMBOX_APP_CSRM_ENABLED: "false",
      IDAMBOX_SEED_LMS: "false", NODE_ENV: "test", CSRM_ENVIRONMENT: "development", CSRM_DEV_IDENTITY: "false",
      STRAPI_TELEMETRY_DISABLED: "true", ...options.environment,
      IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "false",
    };
    // Set these before compile/load as well, so no developer .env is ever loaded.
    Object.assign(process.env, environment);
    const booted = await bootDisposableStrapi<Core.Strapi>(backendDir, label, environment, { database });
    // Tests drive the job runner themselves unless they opt in to the boot-started worker.
    const quiet = async (instance: Core.Strapi) => { if (!options.jobWorker) await stopBackgroundJobWorker(instance); };
    await quiet(booted.strapi);
    let closed = false;
    return {
      get strapi() { return booted.strapi; },
      dialect: database.dialect,
      restart: async () => {
        try { const restarted = await booted.restart(); await quiet(restarted); return restarted; }
        catch (error) { restore(); throw error; }
      },
      close: async () => {
        if (closed) return;
        closed = true;
        try { await booted.close(); }
        finally {
          try { if (owned) await database?.cleanup(); } finally { restore(); }
        }
      },
    };
  } catch (error) {
    try { if (owned) await database?.cleanup(); } finally { restore(); }
    throw error;
  }
}
