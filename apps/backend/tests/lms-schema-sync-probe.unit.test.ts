/// <reference lib="es2021.promise" />
import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

type Probe = {
  parseArgs(args: string[]): { database: string; runId: string };
  postgresTarget(env: NodeJS.ProcessEnv): Record<string, unknown> | null;
  assertDatabase(runtime: string, config: unknown, expected: unknown): Promise<void>;
  generateRegistration(runtime: string): Promise<void>;
  removeRegistration(runtime: string): Promise<void>;
  unavailable(error: unknown): boolean;
  PENDING: number;
  TYPE: string;
  TABLE: string;
};
const backend = path.resolve(__dirname, "../../..");
const nativeImport = new Function("url", "return import(url)") as (url: string) => Promise<Probe>;
const probe = () => nativeImport(pathToFileURL(path.join(backend, "scripts/lms-benchmark/schema-sync-probe.mjs")).href);
const runsRoot = path.join(backend, ".tmp/lms-benchmark");
const exists = (file: string) => access(file).then(() => true, () => false);

async function scratch(work: (runtime: string) => Promise<void>): Promise<void> {
  await mkdir(runsRoot, { recursive: true });
  const runtime = await mkdtemp(path.join(runsRoot, "unit-schema-sync-"));
  try { await work(runtime); } finally { await rm(runtime, { recursive: true, force: true }); }
}

test("probe requires an explicit dialect and fresh run identifier and rejects unknown/duplicate flags", async () => {
  const p = await probe();
  assert.deepEqual(p.parseArgs(["--database=sqlite", "--run-id=unit"]), { database: "sqlite", runId: "unit" });
  for (const args of [[], ["--database=mysql", "--run-id=x"], ["--database=sqlite"],
    ["--database=sqlite", "--database=postgres", "--run-id=x"], ["--database=sqlite", "--run-id=x", "--filename=data.db"]]) {
    assert.throws(() => p.parseArgs(args));
  }
});

test("SQLite refuses development/default/outside databases and redirected disposable files before boot", async () => {
  const p = await probe();
  await scratch(async (runtime) => {
    const expected = { database: "sqlite" };
    const filename = path.join(runtime, "schema-sync.sqlite");
    await p.assertDatabase(runtime, { client: "sqlite", connection: { filename } }, expected);
    for (const unsafe of [path.join(backend, ".tmp/data.db"), path.join(runtime, "data.db"), ".tmp/data.db", runtime]) {
      await assert.rejects(p.assertDatabase(runtime, { client: "sqlite", connection: { filename: unsafe } }, expected));
    }
    await assert.rejects(p.assertDatabase(backend, { client: "sqlite", connection: { filename } }, expected));
    await assert.rejects(p.assertDatabase(runtime, { client: "postgres", connection: { filename } }, expected));
    // Directory junctions work without Windows symlink privileges. Even an in-root target is refused.
    const target = path.join(runtime, "target");
    const redirect = path.join(runtime, "redirect");
    await mkdir(target);
    await symlink(target, redirect, process.platform === "win32" ? "junction" : "dir");
    await assert.rejects(p.assertDatabase(redirect, { client: "sqlite", connection: { filename: path.join(redirect, "schema-sync.sqlite") } }, expected), /junction|redirect/i);
  });
});

test("registration and removal stay disposable, remove source and compiled copies, and preserve neighbours", async () => {
  const p = await probe();
  await assert.rejects(p.generateRegistration(backend), /Disposable/);
  await assert.rejects(p.removeRegistration(backend), /Disposable/);
  await scratch(async (runtime) => {
    await p.generateRegistration(runtime);
    const source = path.join(runtime, "src/api", p.TYPE);
    const schema = JSON.parse(await readFile(path.join(source, "content-types", p.TYPE, "schema.json"), "utf8"));
    assert.equal(schema.collectionName, p.TABLE);
    assert.equal(schema.options.draftAndPublish, false);
    await assert.rejects(p.generateRegistration(runtime), /EEXIST/);
    const compiled = path.join(runtime, "dist/src/api", p.TYPE);
    await mkdir(compiled, { recursive: true });
    await writeFile(path.join(compiled, "sentinel.json"), "{}");
    const neighbour = path.join(runtime, "src/api/keep-me.txt");
    await writeFile(neighbour, "keep");
    await p.removeRegistration(runtime);
    assert.equal(await exists(source), false);
    assert.equal(await exists(compiled), false);
    assert.equal(await readFile(neighbour, "utf8"), "keep");
    await p.removeRegistration(runtime);
  });
});

test("PostgreSQL requires disposable confirmation and fixes the loopback gate endpoint and owned schema", async () => {
  const p = await probe();
  assert.equal(p.postgresTarget({}), null);
  const env = { IAM_PG_GATE_DB: "iam_pg_gate", IAM_PG_GATE_USER: "unit-user", IAM_PG_GATE_PASSWORD: "unit-only-value", LMS_SCHEMA_SYNC_DISPOSABLE_DATABASE: "iam_pg_gate" };
  assert.throws(() => p.postgresTarget({ ...env, LMS_SCHEMA_SYNC_DISPOSABLE_DATABASE: "" }), /disposable/);
  assert.throws(() => p.postgresTarget({ ...env, IAM_PG_GATE_DB: "production", LMS_SCHEMA_SYNC_DISPOSABLE_DATABASE: "production" }), /disposable/);
  const target = p.postgresTarget(env);
  assert.ok(target);
  assert.equal(target.host, "127.0.0.1");
  assert.equal(target.port, 15432);
  await scratch(async (runtime) => {
    const schema = "lms_schema_sync_0123456789abcdef01234567";
    const connection = { ...target, schema, ssl: false };
    const expected = { database: "postgres", env, schema };
    await p.assertDatabase(runtime, { client: "postgres", connection }, expected);
    for (const change of [{ schema: "public" }, { host: "shared-db" }, { port: 5432 }, { database: "production" },
      { connectionString: "postgres://unsafe" }, { user: "other" }, { password: "other" }, { ssl: true }]) {
      await assert.rejects(p.assertDatabase(runtime, { client: "postgres", connection: { ...connection, ...change } }, expected));
    }
    await assert.rejects(p.assertDatabase(runtime, { client: "postgres", connection }, { ...expected, schema: "public" }));
  });
});

test("unavailable PostgreSQL is PENDING with a distinct exit; authentication and SQL errors are failures", async () => {
  const p = await probe();
  assert.equal(p.PENDING, 2);
  for (const code of ["ECONNREFUSED", "ETIMEDOUT", "EHOSTUNREACH", "ENETUNREACH", "ECONNRESET"]) {
    assert.equal(p.unavailable(Object.assign(new Error(), { code })), true);
  }
  assert.equal(p.unavailable(new AggregateError([Object.assign(new Error(), { code: "ECONNREFUSED" })])), true);
  for (const error of [Object.assign(new Error(), { code: "28P01" }), Object.assign(new Error(), { code: "42501" }), new Error(), new AggregateError([])]) {
    assert.equal(p.unavailable(error), false);
  }
});
