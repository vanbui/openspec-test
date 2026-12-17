import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";

import { claimDatabaseFile, copySeededTemplate, saveSeededTemplate, seededTemplatePath } from "./helpers/seeded-database-template";

/*
 * What the integration harness may reuse between test files, and when it must not: the compiled backend and the seeded
 * database. `compileBackendOnce` also remembers its answer per process, so each case loads the module again.
 */

async function scratch(t: TestContext): Promise<string> {
  const directory = await mkdtemp(path.join(os.tmpdir(), "harness-reuse-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

/** The helper as another test file's process would load it. */
function freshCompileOnce(): typeof import("./helpers/backend-build").compileBackendOnce {
  const file = require.resolve("./helpers/backend-build");
  delete require.cache[file];
  return (require(file) as typeof import("./helpers/backend-build")).compileBackendOnce;
}

async function backend(t: TestContext) {
  const appDir = await scratch(t);
  await mkdir(path.join(appDir, "src"));
  await writeFile(path.join(appDir, "src", "index.ts"), "export const value = 1;\n");
  let compiles = 0;
  const compile = async ({ appDir: from }: { appDir: string }) => {
    compiles += 1;
    await mkdir(path.join(from, "dist"), { recursive: true });
    await writeFile(path.join(from, "dist", "index.js"), `compiled ${compiles}`);
    return { appDir: from, distDir: path.join(from, "dist") };
  };
  return { appDir, compile, compiles: () => compiles };
}

test("a second process reuses the compiled backend while its source is the same", async (t) => {
  const { appDir, compile, compiles } = await backend(t);
  const first = await freshCompileOnce()(appDir, compile);
  const second = await freshCompileOnce()(appDir, compile);
  assert.equal(compiles(), 1);
  assert.deepEqual(second, first);
});

test("changed, added or removed source compiles again and gets another digest", async (t) => {
  const { appDir, compile, compiles } = await backend(t);
  const digests = [(await freshCompileOnce()(appDir, compile)).inputs];
  await writeFile(path.join(appDir, "src", "index.ts"), "export const value = 2;\n");
  digests.push((await freshCompileOnce()(appDir, compile)).inputs);
  await writeFile(path.join(appDir, "src", "schema.json"), "{}");
  digests.push((await freshCompileOnce()(appDir, compile)).inputs);
  await rm(path.join(appDir, "src", "index.ts"));
  digests.push((await freshCompileOnce()(appDir, compile)).inputs);
  assert.equal(compiles(), 4);
  assert.equal(new Set(digests).size, 4);
});

test("a dist that something else wrote or removed is compiled again", async (t) => {
  const { appDir, compile, compiles } = await backend(t);
  await freshCompileOnce()(appDir, compile);
  await writeFile(path.join(appDir, "dist", "index.js"), "written by another build");
  await freshCompileOnce()(appDir, compile);
  assert.equal(compiles(), 2);
  await rm(path.join(appDir, "dist"), { recursive: true });
  await freshCompileOnce()(appDir, compile);
  assert.equal(compiles(), 3);
});

test("a failed compile leaves nothing to reuse", async (t) => {
  const { appDir, compile, compiles } = await backend(t);
  await assert.rejects(freshCompileOnce()(appDir, async () => { throw new Error("TYPE_ERROR"); }), /TYPE_ERROR/);
  await freshCompileOnce()(appDir, compile);
  assert.equal(compiles(), 1);
});

test("the template's name changes with each of its parts, and a missing template is not copied", async (t) => {
  const directory = await scratch(t);
  const name = (...parts: string[]) => seededTemplatePath(directory, parts);
  assert.equal(name("source", "", "false"), name("source", "", "false"));
  assert.equal(new Set([name("source", "", "false"), name("other", "", "false"), name("source", "true", "false"), name("source", "", "true"), name("source", "false")]).size, 5);
  assert.equal(await copySeededTemplate(name("source"), path.join(directory, "copy.sqlite")), false);
});

test("saving a template removes the templates of earlier source and leaves every other file", async (t) => {
  const directory = await scratch(t);
  const instance = { db: { connection: { raw: async (_sql: string, [file]: unknown[]) => writeFile(String(file), "seeded") } } };
  const earlier = seededTemplatePath(directory, ["earlier"]);
  const current = seededTemplatePath(directory, ["current"]);
  const database = path.join(directory, "authorization-1.sqlite");
  await writeFile(database, "another file's database");
  await saveSeededTemplate(instance, earlier);
  await saveSeededTemplate(instance, current);
  assert.equal(await copySeededTemplate(earlier, path.join(directory, "copy.sqlite")), false);
  assert.equal(await copySeededTemplate(current, path.join(directory, "copy.sqlite")), true);
  assert.equal(await readFile(path.join(directory, "copy.sqlite"), "utf8"), "seeded");
  assert.equal(await readFile(database, "utf8"), "another file's database");
});

test("a database file belongs to one live process", async (t) => {
  const directory = await scratch(t);
  const file = path.join(directory, "authorization.sqlite");
  const other = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  const ended = new Promise((resolve) => other.once("exit", resolve));
  t.after(() => other.kill());
  await writeFile(`${file}.owner`, String(other.pid));
  await assert.rejects(claimDatabaseFile(file), /TEST_DATABASE_SHARED/);

  // A process that ended without releasing its file does not block the next one.
  other.kill();
  await ended;
  const release = await claimDatabaseFile(file);
  assert.equal(await readFile(`${file}.owner`, "utf8"), String(process.pid));
  await release();
  await assert.rejects(readFile(`${file}.owner`), { code: "ENOENT" });
});
