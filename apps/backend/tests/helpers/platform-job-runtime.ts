import { createHash } from "node:crypto";
import path from "node:path";

import { bootDisposableStrapi, createDisposableDatabase, type DisposableDatabase } from "./lms-disposable-database";
import { startAuthorizationHttpHarness } from "./strapi-http-harness";

export const PLATFORM_JOB_UID = "api::idambox-job.idambox-job";
export const PLATFORM_JOB_BACKEND_DIR = path.resolve(__dirname, "..", "..", "..", "..");

export type JobProbeDocument = { id: number; documentId: string; [key: string]: unknown };
type JobProbeDocuments = {
  create: (input: { data: Record<string, unknown> }) => Promise<JobProbeDocument>;
  findOne: (input: Record<string, unknown>) => Promise<JobProbeDocument | null>;
};
export type JobProbeStrapi = {
  destroy: () => Promise<void>;
  contentTypes: Record<string, { collectionName: string; options: { draftAndPublish: boolean }; attributes: Record<string, unknown> }>;
  documents: (uid: string) => JobProbeDocuments;
  db: { query: (uid: string) => { findOne: (input: Record<string, unknown>) => Promise<JobProbeDocument | null> } };
};

/** Schema probes bypass dispatch; this is the approved tuple encoding, not a queue implementation. */
export function jobProbeDedupeKey(application: string, type: string, dedupeKey: string): string {
  const bytes = [application, type, dedupeKey].map((value) => `${Buffer.byteLength(value, "utf8")}:${value}`).join("");
  return createHash("sha256").update(bytes, "utf8").digest("hex");
}

/** Always run SQLite; an explicitly configured disposable PostgreSQL gate supplies the second engine. */
export async function bootPlatformJobRuntime(dialect: DisposableDatabase["dialect"]) {
  const database = await createDisposableDatabase(PLATFORM_JOB_BACKEND_DIR, "job_schema", dialect === "sqlite" ? {} : process.env);
  if (database.dialect !== dialect) {
    await database.cleanup();
    throw new Error("Requested job schema database is not configured");
  }
  const environment = {
    // Never load a developer's environment file into this isolated boot.
    ENV_PATH: path.join(PLATFORM_JOB_BACKEND_DIR, ".tmp", "platform-job-no-env"),
    IDAMBOX_APP_CSRM_ENABLED: "false", IDAMBOX_APP_LMS_ENABLED: "false",
    STRAPI_TELEMETRY_DISABLED: "true",
  };
  const prior = new Map(Object.keys(environment).map((name) => [name, process.env[name]]));
  const restore = () => {
    for (const [name, value] of prior) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
  Object.assign(process.env, environment);
  try {
    const booted = await bootDisposableStrapi<JobProbeStrapi>(PLATFORM_JOB_BACKEND_DIR, "job_schema", {}, { database });
    return {
      get strapi() { return booted.strapi; },
      dialect: database.dialect,
      restart: booted.restart,
      close: async () => {
        try { await booted.close(); }
        finally {
          try { await database.cleanup(); } finally { restore(); }
        }
      },
    };
  } catch (error) {
    try { await database.cleanup(); } finally { restore(); }
    throw error;
  }
}

/** Reuse the mounted HTTP harness; its database is disposable SQLite, independent of the retention probes. */
export async function startPlatformJobHttpRuntime() {
  const name = "ENV_PATH";
  const prior = process.env[name];
  process.env[name] = path.join(PLATFORM_JOB_BACKEND_DIR, ".tmp", "platform-job-no-env");
  const restore = () => {
    if (prior === undefined) delete process.env[name];
    else process.env[name] = prior;
  };
  try {
    const harness = await startAuthorizationHttpHarness();
    return {
      harness,
      close: async () => { try { await harness.close(); } finally { restore(); } },
    };
  } catch (error) {
    restore();
    throw error;
  }
}
