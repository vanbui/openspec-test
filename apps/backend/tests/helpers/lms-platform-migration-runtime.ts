import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cp, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DisposableDatabase } from "./lms-disposable-database";

/** Rebase only the disposable SQLite filename when the same database is opened by an isolated release copy. */
export function databaseForRuntime(database: DisposableDatabase, backendDir: string, appDir: string): DisposableDatabase {
  if (database.dialect !== "sqlite") return database;
  const filename = path.resolve(backendDir, database.environment.DATABASE_FILENAME);
  return { ...database, environment: { ...database.environment, DATABASE_FILENAME: path.relative(appDir, filename) } };
}

/*
 * A disposable copy of the backend with the approved Phase 1 schema overlaid (records 1, 2, 3 and 5), for plan
 * 01-05g's tests before production activates it in 01-05h. Only the copy under `.tmp/lms-platform-migration/` is
 * written; production `src/api` is never touched. Once production carries the approved attributes the overlay must
 * equal them, which the tests assert.
 */

const ROLE_SCHEMA = path.join("src", "api", "role", "content-types", "role", "schema.json");
const USER_SCHEMA = path.join("src", "api", "idambox-user", "content-types", "idambox-user", "schema.json");
const COPIED = ["src", "config", "types", "database", "package.json", "tsconfig.json"] as const;

/** The exact attribute definitions the approved records state. */
export const APPROVED_ROLE_ATTRIBUTES = Object.freeze({
  // Record 1: one-way, so the Application schema is unchanged.
  application: { type: "relation", relation: "manyToOne", target: "api::application.application", required: true },
  // Record 2.
  birthright: { type: "boolean", required: true, default: false },
  // Record 3: server-derived, private, unique.
  birthrightApplicationKey: { type: "string", private: true, unique: true, maxLength: 24 },
});

export const APPROVED_USER_ATTRIBUTES = Object.freeze({
  // Record 5.
  grantsGeneration: { type: "integer", required: true, default: 0, min: 0, private: true },
});

type Schema = { attributes: Record<string, unknown> };

async function overlay(file: string, attributes: Record<string, unknown>): Promise<void> {
  const schema = JSON.parse(await readFile(file, "utf8")) as Schema;
  for (const [name, definition] of Object.entries(attributes)) {
    if (name in schema.attributes && JSON.stringify(schema.attributes[name]) !== JSON.stringify(definition)) {
      throw new Error(`Production ${name} differs from the approved definition`);
    }
    schema.attributes[name] = definition;
  }
  await writeFile(file, `${JSON.stringify(schema, null, 2)}\n`);
}

export type OwnershipRuntime = { appDir: string; dist: (module: string) => string; cleanup: () => Promise<void> };

/** The boot steps 01-05h activated; a runtime without them lets a test run the migration itself. */
const BOOT_MIGRATION_LINES = [
  "    await ensureRoleDatabaseInvariants(strapi);",
  "    await migrateApplicationRoles(strapi);",
  "    await backfillGrantsGeneration(strapi);",
];

async function runtimeDirectory(backendDir: string, label: string): Promise<string> {
  if (!/^[a-z0-9-]{1,24}$/.test(label)) throw new Error("Runtime label must be short kebab case");
  const root = path.join(backendDir, ".tmp", "lms-platform-migration");
  const appDir = path.join(root, `${label}-${process.pid}-${randomBytes(4).toString("hex")}`);
  if (path.relative(root, appDir).startsWith("..")) throw new Error("Runtime escaped its root");
  await mkdir(appDir, { recursive: true });
  await mkdir(path.join(appDir, "public", "uploads"), { recursive: true });
  return appDir;
}

const runtime = (appDir: string): OwnershipRuntime => ({
  appDir,
  dist: (module) => path.join(appDir, "dist", "src", module),
  // A release runtime can still be flushing files after destroy; retry ENOTEMPTY rather than fail the proof.
  cleanup: async () => { await rm(appDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); },
});

/**
 * The backend exactly as committed at `revision` (the previous release), extracted with git archive. Only the backend's
 * own files are taken: no environment files, dependencies or build output.
 */
export async function createReleaseRuntime(backendDir: string, revision: string, label: string): Promise<OwnershipRuntime> {
  if (!/^[0-9a-f]{7,40}$/.test(revision)) throw new Error("Release revision must be a commit id");
  const appDir = await runtimeDirectory(backendDir, label);
  const archive = path.join(appDir, "release.tar");
  const repository = path.resolve(backendDir, "..", "..");
  try {
    execFileSync("git", ["cat-file", "-e", `${revision}^{commit}`], { cwd: repository, stdio: "ignore" });
  } catch {
    throw new Error(`Release revision ${revision} is not in this clone; the test needs full git history (a CI checkout needs fetch-depth: 0)`);
  }
  execFileSync("git", ["archive", "--format=tar", `--output=${archive}`, `${revision}:apps/backend`, ...COPIED], { cwd: repository });
  execFileSync("tar", ["-xf", "release.tar"], { cwd: appDir });
  await rm(archive);
  return runtime(appDir);
}

export async function createOwnershipRuntime(backendDir: string, label: string,
  options: { bootMigration?: boolean } = {}): Promise<OwnershipRuntime> {
  const appDir = await runtimeDirectory(backendDir, label);
  for (const entry of COPIED) {
    const source = path.join(backendDir, entry);
    try { await lstat(source); } catch { continue; }
    await cp(source, path.join(appDir, entry), {
      recursive: true, errorOnExist: true, force: false,
      filter: (candidate) => !/(^|[\\/])(\.env(\..*)?|node_modules|\.tmp|dist|\.git)$/i.test(candidate),
    });
  }
  await overlay(path.join(appDir, ROLE_SCHEMA), APPROVED_ROLE_ATTRIBUTES);
  await overlay(path.join(appDir, USER_SCHEMA), APPROVED_USER_ATTRIBUTES);
  if (options.bootMigration === false) {
    const index = path.join(appDir, "src", "index.ts");
    let source = (await readFile(index, "utf8")).split("\r\n").join("\n");
    for (const line of BOOT_MIGRATION_LINES) {
      if (source.split(line).length !== 2) throw new Error(`Boot migration line not found once: ${line.trim()}`);
      source = source.replace(line, "");
    }
    await writeFile(index, source);
  }
  return runtime(appDir);
}

/** The approved attributes as production currently declares them (empty before 01-05h). */
export async function productionOwnershipAttributes(backendDir: string) {
  const read = async (file: string) => (JSON.parse(await readFile(path.join(backendDir, file), "utf8")) as Schema).attributes;
  const role = await read(ROLE_SCHEMA);
  const user = await read(USER_SCHEMA);
  const pick = (attributes: Record<string, unknown>, names: string[]) =>
    Object.fromEntries(names.filter((name) => name in attributes).map((name) => [name, attributes[name]]));
  return {
    role: pick(role, Object.keys(APPROVED_ROLE_ATTRIBUTES)),
    user: pick(user, Object.keys(APPROVED_USER_ATTRIBUTES)),
  };
}
