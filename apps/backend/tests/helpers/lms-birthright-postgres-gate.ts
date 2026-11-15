import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";

/*
 * Plan 01-05i: where the PostgreSQL birthright gate runs. Only the dedicated `iam_pg_gate` service of the iam compose
 * project (127.0.0.1:15432, profile `iam-pg-gate`) is used, never midPoint's or a production database. Settings come
 * from IAM_PG_GATE_USER, IAM_PG_GATE_PASSWORD and IAM_PG_GATE_DB, or, when none is set, from the running service's own
 * container configuration. Credentials are held in memory and never logged. This helper never starts, pulls or changes
 * a container.
 */

export type GateTarget = { host: "127.0.0.1"; port: 15432; database: string; user: string; password: string };
export type GateResolution = { status: "configured"; target: GateTarget; origin: "environment" | "service" } | { status: "absent"; reason: string };

export class GateConfigurationError extends Error {
  constructor(reason: string) {
    super(`PostgreSQL gate configuration refused: ${reason}`);
    this.name = "GateConfigurationError";
  }
}

const VARIABLES = ["IAM_PG_GATE_USER", "IAM_PG_GATE_PASSWORD", "IAM_PG_GATE_DB"] as const;
const DATABASE = /^iam_pg_gate(?:_[a-z0-9_]+)?$/;

function target(user: string, password: string, database: string): GateTarget {
  if (!DATABASE.test(database)) throw new GateConfigurationError("the database must be the dedicated iam_pg_gate database");
  if (!/^[A-Za-z0-9_]{1,63}$/.test(user)) throw new GateConfigurationError("the user name is not a plain identifier");
  return { host: "127.0.0.1", port: 15432, database, user, password };
}

type ServiceReader = () => Record<string, string> | null;

/** The running service's POSTGRES_* settings, or null when it is not running or Docker is unavailable. */
export function readRunningService(repositoryRoot: string): Record<string, string> | null {
  try {
    const compose = path.join(repositoryRoot, "docker", "docker-compose.yaml");
    const id = execFileSync("docker", ["compose", "-f", compose, "--profile", "iam-pg-gate", "ps", "-q", "iam_pg_gate"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 20_000 }).trim();
    if (!/^[0-9a-f]{12,64}$/.test(id)) return null;
    const env = JSON.parse(execFileSync("docker", ["inspect", "--format", "{{json .Config.Env}}", id],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 20_000 })) as string[];
    return Object.fromEntries(env.map((entry) => [entry.slice(0, entry.indexOf("=")), entry.slice(entry.indexOf("=") + 1)]));
  } catch {
    return null;
  }
}

export function resolveGate(env: NodeJS.ProcessEnv, service: ServiceReader): GateResolution {
  const present = VARIABLES.filter((name) => env[name] !== undefined && env[name] !== "");
  if (present.length === VARIABLES.length) {
    return { status: "configured", origin: "environment", target: target(env.IAM_PG_GATE_USER!, env.IAM_PG_GATE_PASSWORD!, env.IAM_PG_GATE_DB!) };
  }
  if (present.length) throw new GateConfigurationError(`partial settings (${present.join(", ")} set, others missing)`);
  const running = service();
  if (!running) return { status: "absent", reason: "no IAM_PG_GATE_* settings and no running iam_pg_gate service" };
  const { POSTGRES_USER: user, POSTGRES_PASSWORD: password, POSTGRES_DB: database } = running;
  if (!user || !password || !database) throw new GateConfigurationError("the running iam_pg_gate service has incomplete settings");
  return { status: "configured", origin: "service", target: target(user, password, database) };
}

type PgClient = { connect: () => Promise<void>; query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>; end: () => Promise<void> };
const pg = () => require("pg") as { Client: new (options: Record<string, unknown>) => PgClient };

/** Unreachable is absence (SKIP); authentication or any other failure of a reachable server is a failure. */
export async function probeGate(gate: GateTarget): Promise<{ reachable: true } | { reachable: false; reason: string }> {
  const client = new (pg().Client)({ ...gate, connectionTimeoutMillis: 5_000 });
  try {
    await client.connect();
    await client.query("select 1");
    return { reachable: true };
  } catch (error) {
    const code = (error as { code?: string }).code ?? "";
    if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH"].includes(code) || /timeout/i.test(String((error as Error).message))) {
      return { reachable: false, reason: `iam_pg_gate is not reachable (${code || "timeout"})` };
    }
    throw new GateConfigurationError(`the reachable server refused the gate (${code || "error"})`);
  } finally {
    await client.end().catch(() => undefined);
  }
}

/** A newly named database on the gate server, owned by this run and dropped afterwards. */
export async function createGateDatabase(gate: GateTarget): Promise<{ database: string; drop: () => Promise<void> }> {
  const database = `iam_pg_gate_lms_${randomBytes(6).toString("hex")}`;
  const admin = new (pg().Client)({ ...gate, connectionTimeoutMillis: 5_000 });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${database}"`);
  } catch (error) {
    await admin.end();
    throw error;
  }
  return {
    database,
    drop: async () => {
      try {
        await admin.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()", [database]);
        await admin.query(`DROP DATABASE IF EXISTS "${database}"`);
      } finally {
        await admin.end();
      }
    },
  };
}

/** Rejects the run when the deadline passes first. */
export async function withDeadline<T>(milliseconds: number, label: string, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`DEADLINE_${label}`)), milliseconds);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

/** Both parties reach it before either continues. */
export function barrier(parties: number) {
  let arrived = 0;
  let release!: () => void;
  const open = new Promise<void>((resolve) => { release = resolve; });
  return async () => {
    arrived += 1;
    if (arrived === parties) release();
    await open;
  };
}
