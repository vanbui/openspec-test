import { createHash } from "node:crypto";
import { copyFile, mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import path from "node:path";

/*
 * A SQLite file holding a booted backend right after `seedCsrmData`, for harness starts to copy. Its name carries a
 * digest of the compiled source and of everything else that changes what the boot and the seed write, so a change to a
 * schema or a seed makes a new one. It never holds an API token, a fixture person or a test's own record.
 */

type SqliteInstance = { db: { connection: { raw: (sql: string, bindings: unknown[]) => Promise<unknown> } } };

const PREFIX = "seeded-csrm-";

export function seededTemplatePath(directory: string, parts: readonly string[]): string {
  return path.join(directory, `${PREFIX}${createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32)}.sqlite`);
}

/** Copies the template to `filename`; false when there is none yet. */
export async function copySeededTemplate(template: string, filename: string): Promise<boolean> {
  try {
    await copyFile(template, filename);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

/** Saves the running instance's database as the template and removes the templates of earlier source. */
export async function saveSeededTemplate(strapi: SqliteInstance, template: string): Promise<void> {
  const directory = path.dirname(template);
  const pending = `${template}.${process.pid}`;
  await rm(pending, { force: true });
  // VACUUM INTO writes a consistent copy while the instance keeps its connection.
  await strapi.db.connection.raw("VACUUM INTO ?", [pending]);
  await rename(pending, template);
  for (const name of await readdir(directory)) {
    if (name.startsWith(PREFIX) && name.endsWith(".sqlite") && name !== path.basename(template)) await rm(path.join(directory, name), { force: true });
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Claims a database file for this process. A second live process that names the same file is refused, so no test file
 * can read another's writes. A claim left by a process that has ended is taken over.
 */
export async function claimDatabaseFile(filename: string): Promise<() => Promise<void>> {
  const claim = `${filename}.owner`;
  await mkdir(path.dirname(filename), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const handle = await open(claim, "wx");
      await handle.writeFile(String(process.pid));
      await handle.close();
      return () => rm(claim, { force: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const owner = Number(await readFile(claim, "utf8").catch(() => ""));
      if (owner === process.pid) return () => rm(claim, { force: true });
      if (Number.isInteger(owner) && owner > 0 && isRunning(owner)) throw new Error(`TEST_DATABASE_SHARED: process ${owner} is using ${path.basename(filename)}`);
      await rm(claim, { force: true });
    }
  }
  throw new Error(`TEST_DATABASE_SHARED: ${path.basename(filename)}`);
}
