import path from "node:path";
import { promises as fs } from "node:fs";
import type { Core } from "@strapi/strapi";
import { assertFixtureGate, assertLocalConfiguration } from "./gates";
import { scenarioNames, fixtureReport, type ScenarioName, type FixtureReport } from "./report";
import { containedPath, privateLinkOutput, quietFixtureOperation } from "./local-transports";

/** Strict selectors only; no implicit administrator, target database or overwrite flag. */
export function parseFixtureArguments(args: readonly string[]) {
  assertFixtureGate();
  const values = new Map<string, string>();
  for (let i = 0; i < args.length; i += 2) {
    if (!["--database", "--admin-id", "--scenarios", "--private-output"].includes(args[i]) || !args[i + 1]
      || values.has(args[i]) || args[i + 1].startsWith("--")) throw new Error("FIXTURE_USAGE");
    values.set(args[i], args[i + 1]);
  }
  const database = values.get("--database"), id = values.get("--admin-id");
  const scenarios = (values.get("--scenarios") ?? "all") === "all" ? [...scenarioNames] : values.get("--scenarios")!.split(",") as ScenarioName[];
  if (!database || !id || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || !scenarios.length
    || new Set(scenarios).size !== scenarios.length || scenarios.some(value => !scenarioNames.includes(value))) throw new Error("FIXTURE_USAGE");
  return { database, adminId: Number(id), scenarios, privateOutput: values.get("--private-output") };
}

/** Gate and local preflight execute before application/runtime imports, including injected loaders. */
export async function runFixtureCli(args: readonly string[], load?: () => Promise<Core.Strapi>): Promise<FixtureReport> {
  assertFixtureGate(); assertLocalConfiguration();
  const options = parseFixtureArguments(args), appDir = process.cwd(), repository = path.resolve(appDir, "../..");
  // The explicit target is an existing isolated world under this reserved directory, never the ordinary data.db.
  if (!/^\.tmp[\\/]lms-uat[\\/][a-z0-9-]+\.sqlite$/.test(options.database)) throw new Error("FIXTURE_DATABASE_REQUIRED");
  const database = await containedPath(appDir, options.database);
  if (!(await fs.stat(database)).isFile()) throw new Error("FIXTURE_DATABASE_REQUIRED");
  const output = options.privateOutput ? await privateLinkOutput(repository, options.privateOutput) : undefined;
  // Refuse a lock left by an interrupted invocation; never guess that it is safe to remove it.
  const lockPath = `${database}.fixtures-lock`;
  let lock;
  try { lock = await fs.open(lockPath, "wx", 0o600); }
  catch { throw new Error("FIXTURE_ALREADY_RUNNING"); }
  const priorDatabase = process.env.DATABASE_FILENAME, priorEnvPath = process.env.ENV_PATH;
  const noEnvPath = path.join(appDir, ".tmp/lms-uat/.fixture-no-env");
  let host: Core.Strapi | undefined;
  try {
    // Do not allow a dotenv file to turn on transports after their preflight.
    if (await fs.lstat(noEnvPath).then(() => true, error => { if (error.code === "ENOENT") return false; throw error; })) throw new Error("FIXTURE_ENV_FILE_REFUSED");
    process.env.ENV_PATH = noEnvPath;
    process.env.DATABASE_FILENAME = path.relative(appDir, database);
    return await quietFixtureOperation(async () => {
      if (load) host = await load();
      else {
        const { markAdministrationBoot } = await import("../../src/bootstrap/boot-mode");
        markAdministrationBoot();
        const runtime: typeof import("@strapi/strapi") = require("@strapi/strapi");
        host = await runtime.createStrapi({ appDir, distDir: path.join(appDir, "dist") }).load();
      }
      assertLocalConfiguration();
      const { runFixtures } = await import("./runner");
      return runFixtures(host, { adminId: options.adminId, scenarios: options.scenarios, output });
    });
  } finally {
    try {
      if (host) await quietFixtureOperation(async () => {
        const pool = host!.db.connection.client.pool;
        for (let i = 0; i < 40 && (pool.numUsed() || pool.numPendingAcquires()); i++) await new Promise(resolve => setTimeout(resolve, 25));
        await host!.destroy();
      });
    } finally {
      if (priorDatabase === undefined) delete process.env.DATABASE_FILENAME; else process.env.DATABASE_FILENAME = priorDatabase;
      if (priorEnvPath === undefined) delete process.env.ENV_PATH; else process.env.ENV_PATH = priorEnvPath;
      await lock.close(); await fs.unlink(lockPath);
    }
  }
}

export async function main(): Promise<void> {
  // Keep only the reconstructed machine-readable report on the process's output.
  const write = process.stdout.write.bind(process.stdout);
  try {
    assertFixtureGate();
    const result = fixtureReport((await runFixtureCli(process.argv.slice(2))).scenarios);
    write(`${JSON.stringify(result)}\n`); process.exitCode = result.exitCode;
  } catch {
    write('{"exitCode":1,"code":"FIXTURE_COMMAND_REFUSED"}\n'); process.exitCode = 1;
  }
}
if (require.main === module) void main();
