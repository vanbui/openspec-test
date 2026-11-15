import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { access, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import knex from "knex";

/*
 * The LMS go/no-go benchmark harness (01-01). Its maintained .mjs modules are imported from the repository
 * script path, never from compiled output, so these tests exercise the code the CLI runs.
 */
type Mod = Record<string, any>;
const backend = path.resolve(__dirname, "../../..");
const scripts = path.join(backend, "scripts", "lms-benchmark");
// Preserve a native dynamic import when this file is compiled to CommonJS.
const nativeImport = new Function("url", "return import(url)") as (url: string) => Promise<Mod>;
const moduleAt = (name: string) => nativeImport(pathToFileURL(path.join(scripts, `${name}.mjs`)).href);
const runsRoot = path.join(backend, ".tmp", "lms-benchmark");
const exists = async (target: string) => access(target).then(() => true, () => false);

async function scratch(prefix: string): Promise<string> {
  await mkdir(runsRoot, { recursive: true });
  return mkdtemp(path.join(runsRoot, `unit-${prefix}-`));
}

async function withSqlite(work: (db: ReturnType<typeof knex>) => Promise<void>): Promise<void> {
  const directory = await scratch("sql");
  const db = knex({ client: "better-sqlite3", connection: { filename: path.join(directory, "counter.sqlite") }, useNullAsDefault: true });
  try {
    await db.schema.createTable("fixture", (table) => { table.integer("id"); });
    await work(db);
  } finally {
    await db.destroy();
    await rm(directory, { recursive: true, force: true });
  }
}

test("SQL attribution counts nested and parallel statements per invocation and ignores unrelated queries", async () => {
  const { attachQueryCounter } = await moduleAt("query-counter");
  await withSqlite(async (db) => {
    const counter = attachQueryCounter(db);
    try {
      let release!: () => void;
      let reached!: () => void;
      const hold = new Promise<void>((resolve) => { release = resolve; });
      const ready = new Promise<void>((resolve) => { reached = resolve; });
      const first = counter.measure(async () => {
        await db("fixture").select();
        reached();
        await hold;
        // Nested population: a further statement issued from a nested async step, and two in parallel.
        await Promise.resolve().then(() => db("fixture").count());
        await Promise.all([db("fixture").select("id"), db.raw("select 2")]);
      });
      await ready;
      const before = counter.stats().unattributed;
      await db("fixture").insert({ id: 1 }); // unrelated work while the first invocation is suspended
      assert.equal(counter.stats().unattributed, before + 1);
      const second = await counter.measure(() => db("fixture").select());
      release();
      const a = await first;
      assert.equal(a.sample.roundTrips, 4);
      assert.equal(second.sample.roundTrips, 1);
      assert.notEqual(a.sample.callId, second.sample.callId);
      const ids = [...a.sample.queries, ...second.sample.queries].map((query: Mod) => query.queryId);
      assert.equal(new Set(ids).size, 5, "every executed statement has its own correlated id");
      const serialised = JSON.stringify(a.sample);
      assert.ok(!/select|fixture|insert/i.test(serialised), "no SQL text is retained");
    } finally { counter.close(); }
  });
});

test("SQL attribution keeps concurrently overlapping invocations independent", async () => {
  const { attachQueryCounter } = await moduleAt("query-counter");
  await withSqlite(async (db) => {
    const counter = attachQueryCounter(db);
    try {
      const tick = () => new Promise((resolve) => setImmediate(resolve));
      const work = (n: number) => counter.measure(async () => {
        for (let i = 0; i < n; i += 1) { await db.raw("select ?", [i]); await tick(); }
      });
      const [three, five, one] = await Promise.all([work(3), work(5), work(1)]);
      assert.deepEqual([three.sample.roundTrips, five.sample.roundTrips, one.sample.roundTrips], [3, 5, 1]);
      assert.equal(new Set([three.sample.callId, five.sample.callId, one.sample.callId]).size, 3);
    } finally { counter.close(); }
  });
});

test("SQL attribution flags transaction control, isolates nested contexts, escapes and cleans up on failure", async () => {
  const { attachQueryCounter } = await moduleAt("query-counter");
  await withSqlite(async (db) => {
    const initialListeners = db.listenerCount("query");
    let counter = attachQueryCounter(db);
    try {
      assert.throws(() => attachQueryCounter(db), /already attached/);
      const transaction = await counter.measure(() => db.transaction(async (trx) => { await trx("fixture").select(); }));
      assert.equal(transaction.sample.roundTrips, 3);
      assert.equal(transaction.sample.queries.filter((q: Mod) => q.transactionControl).length, 2);
      assert.ok(transaction.sample.queries.every((q: Mod) => q.inTransaction));

      await assert.rejects(counter.measure(async () => { await db.raw("select 1"); throw new Error("failure fixture"); }), /failure fixture/);
      assert.equal((await counter.measure(() => db.raw("select 1"))).sample.roundTrips, 1, "a rejected call leaves no active context");

      const outer = await counter.measure(async () => {
        await db.raw("select 1");
        const nested = await counter.measure(() => db.raw("select 2"));
        assert.equal(nested.sample.roundTrips, 1);
        await db.raw("select 3");
      });
      assert.equal(outer.sample.roundTrips, 2, "an outer context excludes its nested measured invocation");

      // escape(fn) hands downstream work back to the caller's context (identity middleware pattern).
      let identity: Mod | undefined;
      const request = await counter.measure(async () => {
        identity = (await counter.measure(async (escape: (fn: () => Promise<unknown>) => Promise<unknown>) => {
          await db.raw("select 'identity'");
          await escape(() => db.raw("select 'downstream'"));
        }, "identity")).sample;
      });
      assert.equal(identity?.roundTrips, 1);
      assert.equal(request.sample.roundTrips, 1);

      // A statement issued after its call settled is late: disclosed, never added to round trips.
      let fired!: () => void;
      const lateDone = new Promise<void>((resolve) => { fired = resolve; });
      const early = await counter.measure(async () => {
        setTimeout(() => { void db.raw("select 'late'").then(() => fired()); }, 20);
      });
      await lateDone;
      assert.equal(early.sample.roundTrips, 0);
      assert.equal(early.sample.late, 1);

      counter.close();
      assert.equal(db.listenerCount("query"), initialListeners);
      await assert.rejects(counter.measure(() => db.raw("select 1")), /closed/);
      counter = attachQueryCounter(db);
      assert.equal((await counter.measure(() => db.raw("select 1"))).sample.roundTrips, 1, "re-attachment after close works");
    } finally {
      counter.close();
      assert.equal(db.listenerCount("query"), initialListeners);
    }
  });
});

test("the loader seam captures a compiled module's internal calls and restores the loader on uninstall", async () => {
  const { installLoaderSeam, seamTrailer } = await moduleAt("query-counter");
  const Module = require("node:module") as Mod;
  const originalCompile = (Module.prototype as Mod)._compile;
  const directory = await scratch("seam");
  const compiledLike = [
    "\"use strict\";",
    "Object.defineProperty(exports, \"__esModule\", { value: true });",
    "exports.loadEffectiveGrants = loadEffectiveGrants;",
    "exports.policy = policy;",
    "async function loadEffectiveGrants(strapi, identity) { return { strapi, identity }; }",
    "async function policy(identity) { return loadEffectiveGrants('strapi', identity); }",
  ].join("\n");
  const file = path.join(directory, "csrm-authorization.js");
  const missing = path.join(directory, "missing.js");
  await writeFile(file, compiledLike);
  await writeFile(missing, "exports.other = 1;\n");
  assert.throws(() => seamTrailer("bad name;"), /Invalid/);
  const seam = installLoaderSeam(Module, file, "loadEffectiveGrants");
  try {
    assert.throws(() => installLoaderSeam(Module, file, "loadEffectiveGrants"), /already installed/);
    const loaded = require(file) as Mod;
    assert.equal(seam.applied, 1);
    assert.equal(loaded.loadEffectiveGrants.length, 2);
    assert.equal(typeof loaded.loadEffectiveGrants.original, "function");
    const seen: unknown[][] = [];
    seam.setHook((fn: (...args: unknown[]) => unknown, self: unknown, args: unknown[]) => { seen.push(args); return fn.apply(self, args); });
    assert.deepEqual(await loaded.policy("jane"), { strapi: "strapi", identity: "jane" });
    assert.deepEqual(await loaded.loadEffectiveGrants("s", "bob"), { strapi: "s", identity: "bob" });
    assert.deepEqual(seen, [["strapi", "jane"], ["s", "bob"]], "internal and external calls both pass the seam");
    seam.clearHook();
    await loaded.policy("again");
    assert.equal(seen.length, 2, "the cleared seam is a pass-through");
  } finally {
    seam.uninstall();
  }
  const unpatched = installLoaderSeam(Module, missing, "loadEffectiveGrants");
  try { assert.throws(() => require(missing), /seam unavailable/, "a missing loader fails closed"); } finally { unpatched.uninstall(); }
  assert.equal((Module.prototype as Mod)._compile, originalCompile, "uninstall restores the module compiler");
  await rm(directory, { recursive: true, force: true });
});

test("disposable paths refuse traversal, junction redirection and existing run ids", async () => {
  const { runPath, assertInside, createRun } = await moduleAt("catalogue");
  for (const id of ["../escape", "x/y", "x\\y", "C:\\outside", ".", "", "-leading", "a".repeat(81)]) assert.throws(() => runPath(id));
  await assert.rejects(assertInside(runsRoot, path.resolve(runsRoot, "../outside")), /Disposable path/);
  await assert.rejects(assertInside(runsRoot, runsRoot), /Disposable path/);
  const directory = await scratch("junction");
  const outside = await mkdtemp(path.join(backend, ".tmp", "lms-benchmark-outside-"));
  try {
    await symlink(outside, path.join(directory, "link"), "junction");
    await assert.rejects(assertInside(runsRoot, path.join(directory, "link", "benchmark.sqlite")), /Symlink or junction/);
  } finally {
    await rm(directory, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
  const id = `unit-run-${process.pid}`;
  const root = await createRun(id);
  try { await assert.rejects(createRun(id), /already exists/); } finally { await rm(root, { recursive: true, force: true }); }
});

test("the runtime copy takes only the allowlist and never environment files, dependencies, history or uploads", async () => {
  const { copyAllowlist, prepareRuntime, isExcludedEntry } = await moduleAt("catalogue");
  for (const name of [".env", ".env.local", ".ENV.production", "node_modules", ".git", "dist", "data.sqlite", "x.db"]) assert.ok(isExcludedEntry(name), name);
  for (const name of ["src", "environment.ts", "envelope.json"]) assert.ok(!isExcludedEntry(name), name);
  const source = await scratch("source");
  const runs = await scratch("runs");
  try {
    const put = async (relative: string, text = "x") => { await mkdir(path.dirname(path.join(source, relative)), { recursive: true }); await writeFile(path.join(source, relative), text); };
    await put("src/index.ts");
    await put("src/.env");
    await put("src/node_modules/pkg/index.js");
    await put("config/.env.production");
    await put("config/server.ts");
    await put("public/robots.txt");
    await put("public/uploads/user-file.png");
    await put("database/migrations/.gitkeep");
    await put("database/stale.sqlite");
    await put(".env");
    await put("package.json", "{}");
    const target = path.join(runs, "copy");
    await mkdir(target);
    const copied = await copyAllowlist(source, target);
    assert.deepEqual(copied, ["src", "config", "database", "public", "package.json"]);
    assert.ok(await exists(path.join(target, "src/index.ts")));
    assert.ok(await exists(path.join(target, "config/server.ts")));
    assert.ok(await exists(path.join(target, "public/robots.txt")));
    for (const absent of ["src/.env", "src/node_modules", "config/.env.production", "public/uploads/user-file.png", "database/stale.sqlite", ".env"]) {
      assert.ok(!(await exists(path.join(target, absent))), absent);
    }
    const { runtime } = await prepareRuntime(runs, "synthetic", 0, { sourceRoot: source });
    const generated = (await readdir(path.join(runtime, "src/api"))).filter((name) => name.startsWith("lms-bench-"));
    assert.equal(generated.length, 50);
    const { runtime: base } = await prepareRuntime(runs, "base", 0, { sourceRoot: source });
    assert.ok(!(await exists(path.join(base, "src/api"))), "the base condition adds no generated types");
    await assert.rejects(prepareRuntime(runs, "base", 0, { sourceRoot: source }), /EEXIST/, "a runtime is never reused");
    await symlink(path.join(source, "config"), path.join(source, "src", "linked"), "junction");
    const refused = path.join(runs, "refused");
    await mkdir(refused);
    await assert.rejects(copyAllowlist(source, refused), /symlink refused/);
  } finally {
    await rm(source, { recursive: true, force: true });
    await rm(runs, { recursive: true, force: true });
  }
});

test("the child environment inherits no secrets or database settings and keeps identity services off", async () => {
  const { runtimeEnvironment, RUNTIME_FLAGS } = await moduleAt("cli");
  const saved = { DATABASE_URL: process.env.DATABASE_URL, NODE_OPTIONS: process.env.NODE_OPTIONS, APP_KEYS: process.env.APP_KEYS, KEYCLOAK_ISSUER: process.env.KEYCLOAK_ISSUER };
  process.env.DATABASE_URL = "postgres://developer@localhost/normal";
  process.env.NODE_OPTIONS = "--require hostile.js";
  process.env.APP_KEYS = "developer-key";
  process.env.KEYCLOAK_ISSUER = "https://identity.example";
  try {
    const runtime = path.join(runsRoot, "unit-environment", "base", "runtime-0");
    const env = runtimeEnvironment(runtime);
    assert.equal(env.DATABASE_URL, undefined);
    assert.equal(env.NODE_OPTIONS, undefined);
    assert.equal(env.KEYCLOAK_ISSUER, undefined);
    assert.notEqual(env.APP_KEYS, "developer-key");
    assert.equal(env.APP_KEYS.split(",").length, 2);
    assert.notEqual(env.JWT_SECRET, runtimeEnvironment(runtime).JWT_SECRET, "secrets are generated per child");
    for (const flag of ["IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION", "IDAMBOX_KEYCLOAK_SYNC_ENABLED", "IDAMBOX_APP_LMS_ENABLED", "IDAMBOX_SEED_LMS"]) assert.equal(env[flag], "false", flag);
    assert.equal(env.DATABASE_CLIENT, "sqlite");
    assert.equal(env.HOST, "127.0.0.1");
    for (const variable of ["ENV_PATH", "HOME", "TEMP", "IDAMBOX_PRIVATE_LOCAL_DIR"]) assert.ok(env[variable].startsWith(runtime), variable);
    assert.ok(!Object.values(RUNTIME_FLAGS).some((value) => /developer|example/.test(String(value))));
  } finally {
    for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  }
});

test("the synthetic catalogue adds exactly 50 types and 500 FunctionAPIs through existing relations", async () => {
  const { syntheticSchemas, seedSynthetic, syntheticLogicalFixtures } = await moduleAt("catalogue");
  const schemas = syntheticSchemas();
  assert.equal(schemas.length, 50);
  assert.equal(new Set(schemas.map((s: Mod) => s.schema.collectionName)).size, 50);
  const records: Array<{ uid: string; data: Mod }> = [];
  const updates: Mod[] = [];
  const fake = { documents: (uid: string) => ({
    create: async ({ data }: { data: Mod }) => { records.push({ uid, data }); return { documentId: `${uid}-${records.length}` }; },
    findMany: async () => [{ documentId: "bob", roles: [{ documentId: "security-analyst" }] }],
    update: async (input: Mod) => { updates.push(input); return input; },
  }) };
  const counts = await seedSynthetic(fake);
  assert.deepEqual([counts.contentTypes, counts.functions, counts.functionApis, counts.crossApplicationUsers], [50, 50, 500, 2]);
  assert.equal(records.filter((r) => r.uid === "api::function-api.function-api").length, 500);
  const functions = records.filter((r) => r.uid === "api::function.function");
  assert.ok(functions.every((r) => typeof r.data.application === "string" && r.data.functionApis.length === 10));
  const roles = records.filter((r) => r.uid === "api::role.role");
  assert.equal(roles.length, 1);
  assert.ok(roles.every((r) => !("application" in r.data) && !("birthright" in r.data)), "a legacy runtime gets no Role ownership");
  // Once Role ownership is registered (LMS records 1 and 2), the synthetic application owns the synthetic Role.
  const owned: Array<{ uid: string; data: Mod }> = [];
  await seedSynthetic({ ...fake, contentTypes: { "api::role.role": { attributes: { application: {}, birthright: {} } } },
    documents: (uid: string) => ({ ...fake.documents(uid), create: async ({ data }: { data: Mod }) => { owned.push({ uid, data }); return { documentId: `${uid}-${owned.length}` }; } }) });
  const ownedApplication = owned.findIndex((r) => r.uid === "api::application.application");
  const ownedRole = owned.find((r) => r.uid === "api::role.role");
  assert.deepEqual([ownedRole?.data.application, ownedRole?.data.birthright], [`api::application.application-${ownedApplication + 1}`, false]);
  assert.deepEqual(updates[0].data.roles.slice(0, 1), ["security-analyst"], "Bob keeps his CSRM role");
  const person = records.find((r) => r.uid === "api::idambox-user.idambox-user");
  assert.equal(person?.data.roles.length, 2, "the cross-application person holds roles in two applications");
  assert.equal(counts.logicalDigest, (await seedSynthetic(fake)).logicalDigest, "the digest uses stable keys only");
  assert.equal(syntheticLogicalFixtures().functions.flatMap((f: Mod) => f.functionApis).length, 500);
});

test("frozen reads reject forbidden, redirected, empty, missing, reordered and foreign responses", async () => {
  const { validateResponse } = await moduleAt("measure");
  const { reads } = JSON.parse(await readFile(path.join(scripts, "reads.json"), "utf8"));
  assert.deepEqual(reads.map((r: Mod) => [r.operation, r.actor, r.query]), [
    ["GET:/api/v1/me/access", "jane.doe@idambox.com", null],
    ["GET:/api/v1/my_requests", "jane.doe@idambox.com", null],
    ["GET:/api/v1/risks", "bob.doe@idambox.com", null],
  ]);
  const fixtures = { ownedRequestIds: ["own"] };
  const access = { data: { displayName: "Jane Doe", operations: ["GET:/api/v1/me/access", "GET:/api/v1/my_requests"], functions: [{ menuPath: "/app" }, { menuPath: "/app/requests" }] } };
  validateResponse(reads[0], 200, access, fixtures);
  assert.throws(() => validateResponse(reads[0], 403, { data: null, error: { status: 403 } }, fixtures));
  assert.throws(() => validateResponse(reads[0], 302, access, fixtures));
  assert.throws(() => validateResponse(reads[0], 200, { data: { ...access.data, displayName: "Bob Doe" } }, fixtures));
  assert.throws(() => validateResponse(reads[0], 200, { data: { ...access.data, operations: [...access.data.operations].reverse() } }, fixtures));
  assert.throws(() => validateResponse(reads[1], 200, { data: [] }, fixtures));
  assert.throws(() => validateResponse(reads[1], 200, { data: [{ documentId: "own", requestNumber: "RAR-OTHER" }] }, fixtures));
  assert.throws(() => validateResponse(reads[1], 200, { data: [{ documentId: "own", requestNumber: reads[1].fixtureKey }, { documentId: "foreign", requestNumber: "X" }] }, fixtures), /Another requestor/);
  validateResponse(reads[1], 200, { data: [{ documentId: "own", requestNumber: reads[1].fixtureKey }] }, fixtures);
  assert.throws(() => validateResponse(reads[2], 200, { data: [{ documentId: "risk", riskNumber: reads[2].fixtureKey }] }, fixtures));
  validateResponse(reads[2], 200, { data: [{ documentId: "risk", riskNumber: reads[2].fixtureKey, riskStatement: "statement", assessment: { documentId: "a" } }] }, fixtures);
});

test("nearest-rank percentiles and the loader adapter keep paths separate and refuse silent fallbacks", async () => {
  const { percentile, summary, loaderAdapter, measureSeries } = await moduleAt("measure");
  const { attachQueryCounter } = await moduleAt("query-counter");
  assert.equal(percentile([5, 1, 4, 2, 3], 0.5), 3);
  assert.equal(percentile([1, 2, 3, 4], 0.5), 2);
  assert.equal(percentile(Array.from({ length: 200 }, (_, i) => i + 1), 0.95), 190);
  assert.equal(percentile([7], 0.95), 7);
  assert.deepEqual(summary([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200]), { n: 20, p50: 100, p95: 190 });
  for (const values of [[], [-1], [Number.NaN], [Number.POSITIVE_INFINITY]]) assert.throws(() => percentile(values, 0.5));
  assert.throws(() => percentile([1], 0));

  const connection = new EventEmitter();
  const counter = attachQueryCounter(connection);
  try {
    let calls = 0;
    const load = async (_strapi: unknown, identity: Mod) => {
      calls += 1;
      connection.emit("query", { __knexQueryUid: `q-${calls}-a`, sql: "select" });
      connection.emit("query", { __knexQueryUid: `q-${calls}-b`, sql: "select" });
      return { requestorId: 7, identity };
    };
    const baseline = loaderAdapter({ load, strapi: {} });
    assert.equal(baseline.scoped, false);
    assert.deepEqual(baseline.labels, ["uncached-fresh", "uncached-warm", "uncached-repeated-in-request"]);
    const warm: string[] = [];
    const series = await measureSeries({ counter, adapter: baseline, identity: { documentId: "jane" }, warmups: 2, samples: 5, afterWarmup: (label: string) => warm.push(label) });
    assert.deepEqual(Object.keys(series), baseline.labels);
    assert.deepEqual(warm, baseline.labels);
    for (const samples of Object.values(series) as Mod[][]) {
      assert.equal(samples.length, 5);
      assert.ok(samples.every((s) => s.roundTrips === 2 && s.admission === null), "priming calls are never measured");
    }
    // Paths 1 and 2 each prime once per call; path 0 does not: 3 paths x 7 calls + 2 x 7 priming calls.
    assert.equal(calls, 35);

    const scopedLoad = async (_s: unknown, _i: unknown, _application: unknown) => ({ requestorId: 1 });
    // An app-scoped loader without a cache (01-06) is measured on the uncached paths, with the application passed.
    const passed: unknown[] = [];
    const appScoped = loaderAdapter({ load: async (_s: unknown, _i: unknown, application: unknown) => { passed.push(application); return { requestorId: 1 }; }, strapi: {}, application: "csrm" });
    assert.equal(appScoped.scoped, false);
    assert.deepEqual(appScoped.labels, ["uncached-fresh", "uncached-warm", "uncached-repeated-in-request"]);
    await appScoped.load({ documentId: "jane" });
    assert.deepEqual(passed, ["csrm"]);
    assert.throws(() => loaderAdapter({ load, strapi: {}, adapter: { resetCache: () => undefined } }), /requires an adapter/);
    const events: string[] = [];
    const scoped = loaderAdapter({ load: scopedLoad, strapi: {}, application: "csrm", adapter: {
      resetCache: () => { events.push("reset"); },
      withRequest: (_s: unknown, work: () => unknown) => { events.push("request"); return work(); },
      admit: () => { connection.emit("query", { sql: "select" }); return true; },
    } });
    assert.deepEqual(scoped.labels, ["cold-miss", "warm-hit", "repeated-in-request"]);
    const scopedSeries = await measureSeries({ counter, adapter: scoped, identity: { documentId: "bob" }, warmups: 0, samples: 1 });
    assert.equal(scopedSeries["cold-miss"][0].admission.roundTrips, 1, "outside-loader admission is counted separately");
    assert.equal(scopedSeries["cold-miss"][0].roundTrips, 0);
    assert.ok(events.includes("reset"));
  } finally { counter.close(); }
});

const WEB_ROUTES = [
  { route: "/app", actor: "Requestor", deliveredJsBytes: 300000 },
  { route: "/app/review/assessments/{documentId}", actor: "Security Analyst", deliveredJsBytes: 460000 },
];
const webRecord = (want: Mod, measuredAt: string, overrides: Mod = {}) => ({
  route: want.route, actor: want.actor, sampleCount: 5, samples: [1, 2, 3, 4, 5].map(() => ({})), deliveredJsBytes: 200000, ttfbMs: 100, lcpMs: 900,
  budget: { deliveredJsBytes: want.deliveredJsBytes, ttfbMs: 500, lcpMs: 2500 }, browserVersion: "140.0", measuredAt, firstSampleAssets: [{ url: "/_next/static/a.js" }], ...overrides,
});

test("web records count only when fresh, complete, within unchanged budgets and from a successful spec", async () => {
  const { validateWebRecords } = await moduleAt("report");
  const finishedAt = "2026-10-20T10:00:00.000Z";
  const fresh = "2026-10-20T11:00:00.000Z";
  const good = WEB_ROUTES.map((w) => webRecord(w, fresh));
  assert.deepEqual(validateWebRecords(good, WEB_ROUTES, { finishedAt, exitCode: 0 }), []);
  assert.ok(validateWebRecords(good, WEB_ROUTES, { finishedAt, exitCode: 1 }).some((r: string) => /exit status 1/.test(r)));
  assert.ok(validateWebRecords([webRecord(WEB_ROUTES[0], "2026-10-19T00:00:00.000Z"), good[1]], WEB_ROUTES, { finishedAt, exitCode: 0 }).some((r: string) => /stale/.test(r)));
  assert.ok(validateWebRecords([good[0]], WEB_ROUTES, { finishedAt, exitCode: 0 }).some((r: string) => /exactly 1 required/.test(r)));
  assert.ok(validateWebRecords([webRecord(WEB_ROUTES[0], fresh, { ttfbMs: 501 }), good[1]], WEB_ROUTES, { finishedAt, exitCode: 0 }).some((r: string) => /breaches/.test(r)));
  assert.ok(validateWebRecords([webRecord(WEB_ROUTES[0], fresh, { budget: { deliveredJsBytes: 900000, ttfbMs: 500, lcpMs: 2500 } }), good[1]], WEB_ROUTES, { finishedAt, exitCode: 0 }).some((r: string) => /budget differs/.test(r)));
  assert.ok(validateWebRecords([webRecord(WEB_ROUTES[0], fresh, { lcpMs: null }), good[1]], WEB_ROUTES, { finishedAt, exitCode: 0 }).some((r: string) => /lcpMs median not measured/.test(r)));
  assert.ok(validateWebRecords([webRecord(WEB_ROUTES[0], fresh, { samples: [{}] }), good[1]], WEB_ROUTES, { finishedAt, exitCode: 0 }).some((r: string) => /five samples/.test(r)));
});

/*
 * The spec may measure more routes than the frozen set (CSRM's Requestor /app/notifications). Each frozen pair must
 * still appear exactly once; an extra pair is listed as measured outside the frozen set, never counted against it.
 */
test("web records judge only the frozen route/actor set and list extra measured pairs outside it", async () => {
  const { validateWebRecords, webRecordsOutsideFrozenSet, generateReport } = await moduleAt("report");
  const frozen: Mod[] = JSON.parse(await readFile(path.join(scripts, "web-routes.json"), "utf8"));
  assert.equal(frozen.length, 10, "the p1-before baseline froze 10 route/actor pairs");
  const finishedAt = "2026-10-20T10:00:00.000Z";
  const fresh = "2026-10-20T11:00:00.000Z";
  const extra = webRecord({ route: "/app/notifications", actor: "Requestor", deliveredJsBytes: 300000 }, fresh);
  const all = frozen.map((w) => webRecord(w, fresh));

  // 10 frozen + 1 extra: complete, with the extra listed.
  const withExtra = [...all, extra];
  assert.deepEqual(validateWebRecords(withExtra, frozen, { finishedAt, exitCode: 0 }), []);
  assert.deepEqual(webRecordsOutsideFrozenSet(withExtra, frozen), ["Requestor /app/notifications"]);

  // 9 frozen + 1 extra: the missing frozen pair is still incomplete.
  const missing = [...all.slice(1), extra];
  const missingReasons = validateWebRecords(missing, frozen, { finishedAt, exitCode: 0 });
  assert.ok(missingReasons.some((r: string) => r === `${frozen[0].actor} ${frozen[0].route}: 0 records, exactly 1 required`), missingReasons.join("; "));

  // A duplicated frozen pair is incomplete, even with the right total count.
  const duplicated = [...all.slice(0, 9), webRecord(frozen[0], fresh)];
  assert.equal(duplicated.length, 10);
  const duplicateReasons = validateWebRecords(duplicated, frozen, { finishedAt, exitCode: 0 });
  assert.ok(duplicateReasons.some((r: string) => r === `${frozen[0].actor} ${frozen[0].route}: 2 records, exactly 1 required`), duplicateReasons.join("; "));
  assert.ok(duplicateReasons.some((r: string) => r === `${frozen[9].actor} ${frozen[9].route}: 0 records, exactly 1 required`), duplicateReasons.join("; "));

  // The web section lists the extra pair without marking the attempt incomplete.
  const id = `unit-web-extra-${process.pid}`;
  let reportDirectory: string | undefined;
  try {
    await writeRun(id, {
      web: { complete: true, latest: 1, attempts: [{ attempt: 1, complete: true, reasons: [], outsideFrozenSet: ["Requestor /app/notifications"], exitCode: 0, revision: "abc", sha256: "record", specDigest: "spec", copy: "web/attempt-1-baseline-desktop.json" }] },
    });
    reportDirectory = await scratch("report-web-extra");
    const output = path.join(reportDirectory, "lms-go-no-go.md");
    await generateReport({ before: id, output });
    const text = await readFile(output, "utf8");
    assert.match(text, new RegExp(`- ${id}: COMPLETE \\(attempt 1,`));
    assert.match(text, /^ {2}- Measured, outside the frozen set: Requestor \/app\/notifications$/m);
    assert.ok(!/INCOMPLETE: .*notifications/.test(text));
  } finally {
    await rm(path.join(runsRoot, id), { recursive: true, force: true });
    if (reportDirectory) await rm(reportDirectory, { recursive: true, force: true });
  }
});

/** A complete full-protocol run as the CLI writes it, so completeness rules can be proven both ways. */
async function writeRun(id: string, overrides: Mod = {}): Promise<Mod> {
  const { digest } = await moduleAt("catalogue");
  const { protocol } = await moduleAt("measure");
  const root = path.join(runsRoot, id);
  await mkdir(root, { recursive: true });
  const rawFiles: Mod[] = [];
  const write = async (relative: string, value: unknown) => {
    const text = `${JSON.stringify(value)}\n`;
    await mkdir(path.dirname(path.join(root, relative)), { recursive: true });
    await writeFile(path.join(root, relative), text);
    const entry = { path: path.relative(path.resolve(backend, "../.."), path.join(root, relative)).split(path.sep).join("/"), sha256: digest(text) };
    rawFiles.push(entry);
    return entry;
  };
  const sample = (roundTrips: number) => ({ callId: "c", label: "loader", queries: Array.from({ length: roundTrips }, (_, i) => ({ queryId: `q${i}`, transactionControl: false, inTransaction: false })), late: 0, ms: 3, roundTrips, admission: null });
  const labels = ["uncached-fresh", "uncached-warm", "uncached-repeated-in-request"];
  const loader = Object.fromEntries(["jane.doe@idambox.com", "bob.doe@idambox.com"].map((actor) => [actor, Object.fromEntries(labels.map((l) => [l, Array.from({ length: protocol.full.samples }, () => sample(4))]))]));
  const httpSample = { ms: 12, status: 200, loaderCalls: [sample(4)], identity: { roundTrips: 1, queries: [] }, outsideLoader: { roundTrips: 6, queries: [] }, totalRoundTrips: 11 };
  const http = Object.fromEntries(["GET:/api/v1/me/access", "GET:/api/v1/my_requests", "GET:/api/v1/risks"].map((op) => [op, Array.from({ length: protocol.full.samples }, () => httpSample)]));
  const conditions: Mod = {};
  for (const condition of ["base", "synthetic"]) {
    conditions[condition] = [];
    for (let repetition = 0; repetition < protocol.full.repetitions; repetition += 1) {
      conditions[condition].push({
        repetition, compileMs: 1000, bootMs: 5000, databaseVersion: "3.x", fixtureDigest: "fixtures", loaderPathLabels: labels, admission: "not applicable",
        memory: { steadyRssMiB: 300, peakRssMiB: 400, bootPeakRssMiB: 350 }, build: { status: "success", ms: 60000, peakRssMiB: 900 },
        raw: {
          loader: await write(`${condition}/samples-${repetition}/loader-samples.json`, loader),
          http: await write(`${condition}/samples-${repetition}/http-samples.json`, http),
          memory: await write(`${condition}/samples-${repetition}/memory-samples.json`, { samples: [] }),
        },
      });
    }
  }
  const manifest = {
    version: 1, kind: "lms-benchmark-run", id, stage: "before", mode: "full", catalogue: "both", status: "success", dirty: false, revision: "abc", treeDigest: "tree",
    startedAt: "2026-10-20T09:00:00.000Z", finishedAt: "2026-10-20T10:00:00.000Z", host: { cpu: "cpu", logicalCpus: 8, ramBytes: 17179869184, os: "Windows_NT", release: "10", architecture: "x64" },
    versions: { node: "v24", pnpm: "pnpm", backend: "strapi", database: "sqlite" }, protocol, flags: {}, quietHost: { attested: true, samples: [] }, adapter: null,
    conditions, synthetic: { contentTypes: 50, functions: 50, functionApis: 500, application: "app", secondRoleHolders: ["bob"] }, fixtureDigest: "fixtures", syntheticDigest: "synthetic",
    commands: [{ command: "run", exitCode: 0 }], web: { complete: true, attempts: [] }, rawFiles, ...overrides,
  };
  await writeFile(path.join(root, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

test("reports never promote missing, smoke, failed, dirty, unattested or altered runs to evidence", async () => {
  const { incompleteness, generateReport } = await moduleAt("report");
  assert.deepEqual(incompleteness(undefined), ["Missing or unsupported run manifest"]);
  const complete = `unit-complete-${process.pid}`;
  const smoke = `unit-smoke-${process.pid}`;
  let reportDirectory: string | undefined;
  try {
    const manifest = await writeRun(complete);
    const { digest } = await moduleAt("catalogue");
    const raw: Mod = {};
    for (const entry of manifest.rawFiles) {
      const text = await readFile(path.resolve(backend, "../..", entry.path), "utf8");
      raw[entry.path] = digest(text) === entry.sha256 ? { value: JSON.parse(text) } : { reason: "altered" };
    }
    assert.deepEqual(incompleteness(manifest, raw), [], "a complete full run has no incompleteness");
    assert.ok(incompleteness(manifest).some((r: string) => /unverified/.test(r)), "raw samples must be verified");
    for (const [change, pattern] of [
      [{ mode: "smoke" }, /Smoke run/], [{ status: "failed" }, /status failed/], [{ quietHost: { attested: false } }, /Quiet host/],
      [{ dirty: true }, /uncommitted/], [{ web: { complete: false } }, /web performance/], [{ conditions: { ...manifest.conditions, synthetic: manifest.conditions.synthetic.slice(1) } }, /4 of 5/],
    ] as Array<[Mod, RegExp]>) {
      assert.ok(incompleteness({ ...manifest, ...change }, raw).some((r: string) => pattern.test(r)), String(pattern));
    }
    const altered = { ...raw, [manifest.rawFiles[0].path]: { reason: "altered since the run (digest mismatch)" } };
    assert.ok(incompleteness(manifest, altered).some((r: string) => /digest mismatch/.test(r)));

    await writeRun(smoke, { mode: "smoke", dirty: true, quietHost: { attested: false, samples: [] }, web: { complete: false, attempts: [] } });
    reportDirectory = await scratch("report");
    const output = path.join(reportDirectory, "lms-go-no-go.md");
    const first = await generateReport({ before: smoke, output });
    assert.equal(first.appended, true);
    const text = await readFile(output, "utf8");
    assert.match(text, /^# LMS go\/no-go evidence\n\nDecision: PENDING\n/);
    assert.equal(text.match(/^Decision:/gm)?.length, 1, "only the header carries a decision line");
    assert.ok(!/Decision: GO|Decision: NO-GO/.test(text));
    assert.match(text, /SMOKE RUN: NOT MEASUREMENT EVIDENCE/);
    assert.match(text, /Evidence status: INCOMPLETE/);
    assert.match(text, /Implementation acceptance: PENDING|Deltas and implementation acceptance remain PENDING/);
    assert.equal((await generateReport({ before: smoke, output })).appended, false, "an identical snapshot is not appended twice");

    const decided = "# LMS go/no-go evidence\n\nDecision: NO-GO\n- Operator: Example Operator; revision abc; evidence digest bound\n";
    await writeFile(output, decided);
    await generateReport({ before: complete, output });
    const preserved = await readFile(output, "utf8");
    assert.ok(preserved.startsWith(decided), "an operator decision is never overwritten");
    assert.equal(preserved.match(/^Decision:/gm)?.length, 1);
    assert.match(preserved, /Evidence status: COMPLETE/);
    await assert.rejects(generateReport({ before: `unit-missing-${process.pid}`, output }), /no manifest/);
  } finally {
    await rm(path.join(runsRoot, complete), { recursive: true, force: true });
    await rm(path.join(runsRoot, smoke), { recursive: true, force: true });
    if (reportDirectory) await rm(reportDirectory, { recursive: true, force: true });
  }
});

test("the CLI refuses unattested full runs, duplicate or unknown options and other report paths", async () => {
  const { main, parseOptions, HELP } = await moduleAt("cli");
  assert.match(HELP, /--quiet-host=attested/);
  assert.throws(() => parseOptions(["--run-id=a", "--run-id=b"]), /unique/);
  assert.throws(() => parseOptions(["--run-id="]), /unique/);
  assert.throws(() => parseOptions(["run-id=a"]), /unique/);
  const id = `unit-cli-${process.pid}`;
  await assert.rejects(main(["run", "--stage=before", "--catalogue=both", "--mode=full", `--run-id=${id}`]), /--quiet-host=attested/);
  assert.ok(!(await exists(path.join(runsRoot, id))), "a refused run creates no state");
  await assert.rejects(main(["run", "--stage=during", "--catalogue=both", "--mode=smoke", `--run-id=${id}`]), /Invalid/);
  await assert.rejects(main(["run", "--stage=before", "--catalogue=both", "--mode=smoke", `--run-id=${id}`, "--force=true"]), /Unknown option/);
  await assert.rejects(main(["report", "--before=x", "--output=README.md"]), /must be docs\/performance\/lms-go-no-go.md/);
  await assert.rejects(main(["capture-web", `--run-id=${id}`, "--input=apps/csrm/.tmp/performance/baseline-desktop.json"]), /ENOENT|exit-code/);
  await assert.rejects(main(["deploy"]), /Unknown command/);
});
