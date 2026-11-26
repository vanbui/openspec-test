import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { PassThrough } from "node:stream";
import { createServer, request as httpRequest } from "node:http";
import { lmsDatabaseIndexes } from "../src/lms/model/database-invariants";
import publicBody from "../src/middlewares/lms-public-body";
import knex, { type Knex } from "knex";
import type { UID } from "@strapi/strapi";
import router from "../src/api/lms-campus/routes/public-selection";
import selectionController from "../src/api/lms-campus/controllers/public-selection";
import { LMS_SCHEMAS, validateLmsValue } from "../src/lms/http/schemas";
import { createPublicLimiter, normalizePublicContact, PUBLIC_FORM_IP_BUDGET, PUBLIC_FORM_CONTACT_BUDGET, type LimiterHost } from "../src/lms/public/limiter";
import { createDisposableDatabase } from "./helpers/lms-disposable-database";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { assertReviewedLmsRoute, bootLmsEndpointRuntime, repositoryDir, type ReviewedRoute } from "./helpers/lms-endpoint-runtime";

test("public selection mounts only the two reviewed anonymous app-gated routes", () => {
  assert.ok(typeof router !== "function");
  assert.equal(router.type, "content-api");
  assert.deepEqual((router.routes as ReviewedRoute[]).map(route => route.path), ["/v1/lms/public/campuses", "/v1/lms/public/classes"]);
  for (const route of router.routes as ReviewedRoute[]) assertReviewedLmsRoute("lms-campus", "public-selection", route);
});

// The limiter seam uses independent connections to one disposable database.
async function limiterDatabase() {
  const backend = path.join(repositoryDir, "apps/backend");
  const database = await createDisposableDatabase(backend, "public_limiter", {});
  const connect = () => knex({ client: "better-sqlite3", connection: {
    filename: path.join(backend, database.environment.DATABASE_FILENAME),
  }, useNullAsDefault: true, pool: { min: 0, max: 1 } });
  const first = connect(), second = connect();
  await first.raw("PRAGMA busy_timeout = 10");
  await second.raw("PRAGMA busy_timeout = 10");
  await first.schema.createTable("buckets", table => {
    table.increments("id");
    table.string("bucket_key").notNullable();
    table.integer("count").notNullable();
    table.datetime("window_start").notNullable();
    table.datetime("expires_at").notNullable();
  });
  const host = (connection: Knex): LimiterHost => ({ db: {
    connection, dialect: { client: "sqlite" }, getConnection: (table: string) => connection(table),
    metadata: { get: () => ({ tableName: "buckets", attributes: {
      id: { columnName: "id" }, bucketKey: { columnName: "bucket_key" }, count: { columnName: "count" },
      windowStart: { columnName: "window_start" }, expiresAt: { columnName: "expires_at" },
    } }) },
  } } as unknown as LimiterHost);
  return { first, second, host, close: async () => { await first.destroy(); await second.destroy(); await database.cleanup(); } };
}

const peer = (ip = "192.0.2.10", forwarded = "") => ({
  req: { socket: { remoteAddress: ip } }, get: (name: string) => name.toLowerCase() === "x-forwarded-for" ? forwarded : "",
  set: (_name: string, _value: string) => {},
});
const status = (expected: number) => (error: unknown) => {
  assert.equal((error as { status?: number }).status, expected);
  return true;
};

test("independent database limiter instances share 60 reads and reset at the UTC minute", async () => {
  const db = await limiterDatabase();
  try {
    let now = Date.parse("2026-01-01T00:00:10Z");
    const options = { secret: "public-test-secret", now: () => now };
    const first = createPublicLimiter(db.host(db.first), options);
    const second = createPublicLimiter(db.host(db.second), options);
    for (let i = 0; i < 60; i++) await (i % 2 ? first : second).claimRead(peer());
    let retry = "";
    await assert.rejects(second.claimRead({ ...peer(), set: (_name, value) => { retry = value; } }), status(429));
    assert.equal(retry, "50");
    assert.equal((await db.first("buckets").first()).count, 60);
    now = Date.parse("2026-01-01T00:01:00Z");
    await second.claimRead(peer());
    assert.equal((await db.first("buckets")).length, 2);
  } finally { await db.close(); }
});

test("anonymous selection HTTP returns only schema fields and refuses unsafe queries and disabled LMS", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_public");
  try {
    const { strapi } = runtime;
    // Development seeds hold no campus; two fixtures prove labels, stable order and pagination.
    for (const [name, code] of [["Public Campus North", "PCN"], ["Public Campus South", "PCS"]]) {
      await strapi.documents("api::lms-campus.lms-campus").create({ data: { name, code } });
    }
    const snapshot = async () => {
      const uids = Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::") && !uid.includes("lms-public-rate-limit-bucket"));
      return Promise.all(uids.map(async uid => [uid, await strapi.db.query(uid as UID.ContentType).count({})]));
    };
    const before = await snapshot();
    await t.test("campus and class labels have exact schema projections, stable order and campus pagination", async () => {
      for (const resource of ["campuses", "classes"]) {
        const response = await runtime.request(`/api/v1/lms/public/${resource}`);
        assert.equal(response.status, 200);
        const body = await response.json() as { data: Record<string, unknown>[] };
        validateLmsValue(resource === "campuses" ? LMS_SCHEMAS.LmsListPublicCampusesResponse : LMS_SCHEMAS.LmsListPublicClassesResponse, body);
        assert.ok(body.data.length > 0);
        const rows = await strapi.db.query((resource === "campuses" ? "api::lms-campus.lms-campus" : "api::lms-class.lms-class") as UID.ContentType)
          .findMany({ select: ["documentId", resource === "campuses" ? "name" : "className"], orderBy: { documentId: "asc" } });
        assert.deepEqual(body.data, rows.map(row => ({ documentId: row.documentId,
          [resource === "campuses" ? "name" : "className"]: row[resource === "campuses" ? "name" : "className"] })));
      }
      const response = await runtime.request("/api/v1/lms/public/campuses?page=1&pageSize=1");
      const body = await response.json() as { data: unknown[]; meta: { pagination: { pageSize: number } } };
      assert.equal(body.data.length, 1);
      assert.equal(body.meta.pagination.pageSize, 1);
      const filtered = await runtime.request(`/api/v1/lms/public/classes?campus=${"a".repeat(24)}`);
      assert.equal(filtered.status, 200);
      assert.deepEqual((await filtered.json() as { data: unknown }).data, [], "an unknown campus has no classes");
    });
    await t.test("form transport refusals precede routing and leave identity, jobs, providers and audit untouched", async () => {
      let providerCalls = 0;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async () => { providerCalls++; throw new Error("Unexpected provider call"); };
      try {
        for (const [headers, body, expected] of [
          [{ "content-type": "application/json" }, JSON.stringify({ data: "x".repeat(16384) }), 413],
          [{ "content-type": "text/plain" }, "{}", 415],
        ] as const) {
          const response = await runtime.request("/api/v1/lms/enrolments", { method: "POST", headers, body });
          assert.equal(response.status, expected);
          validateLmsValue(LMS_SCHEMAS.LmsError, await response.json());
        }
        const response = await new Promise<number>((resolve, reject) => {
          const req = httpRequest(`${runtime.baseUrl}/api/v1/lms/enrolments`, {
            method: "POST", headers: { "Content-Type": "application/json", "Transfer-Encoding": "chunked" },
          }, res => { res.resume(); res.on("end", () => resolve(res.statusCode!)); });
          req.on("error", reject);
          req.write(Buffer.alloc(8192, 32));
          req.write(Buffer.alloc(8192, 32));
          req.end("x");
        });
        assert.equal(response, 413);
        // This existing protected CSRM route must keep its ordinary admission response for large JSON.
        const csrm = "/api/v1/information_systems/selected";
        const baseline = await runtime.request(csrm, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
        const large = await runtime.request(csrm, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: "x".repeat(20000) }) });
        assert.equal(baseline.status, 401);
        assert.equal(large.status, baseline.status);
        assert.equal(providerCalls, 0);
        assert.deepEqual(await snapshot(), before);
      } finally { globalThis.fetch = originalFetch; }
    });
    const refused = async (url: string, expected: number) => {
      const response = await runtime.request(url);
      assert.equal(response.status, expected);
      const body = await response.json() as { data: unknown };
      assert.equal(body.data, null);
      validateLmsValue(LMS_SCHEMAS.LmsError, body);
      assert.deepEqual(await snapshot(), before, "refusals leave domain records and audit events unchanged");
    };
    await t.test("raw Strapi query operators, unknown and repeated keys are refused", async () => {
      for (const resource of ["campuses", "classes"]) for (const query of ["filters[name][$eq]=secret", "populate=*", "fields=name", "sort=name", "page=1&page=2"]) {
        await refused(`/api/v1/lms/public/${resource}?${query}`, 400);
      }
    });
    await t.test("disabled LMS denies anonymous reads", async () => {
      const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      try {
        await refused("/api/v1/lms/public/campuses", 403);
        await refused("/api/v1/lms/public/classes", 403);
      } finally { process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
    });
    await t.test("store failure returns 503 and no selection data", async () => {
      const metadata = strapi.db.metadata.get("api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket");
      const original = metadata.tableName;
      metadata.tableName = "missing_public_bucket_store";
      try { await refused("/api/v1/lms/public/campuses", 503); }
      finally { metadata.tableName = original; }
    });
    await t.test("the 61st combined campus/class read returns 429 without a domain read", async subtest => {
      const fixedNow = Math.floor(Date.now() / 60_000) * 60_000 + 10_000;
      subtest.mock.method(Date, "now", () => fixedNow);
      await strapi.db.query("api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket").deleteMany({ where: {} });
      // Count selection reads at the database boundary, including count queries.
      let reads = 0;
      const observe = (query: { sql: string }) => { if (/select/i.test(query.sql) && /lms_campuses|lms_classes/.test(query.sql)) reads++; };
      strapi.db.connection.on("query", observe);
      try {
        for (let i = 0; i < 60; i++) {
          const response = await runtime.request(`/api/v1/lms/public/${i % 2 ? "campuses" : "classes"}`);
          assert.equal(response.status, 200);
        }
        reads = 0;
        const response = await runtime.request("/api/v1/lms/public/campuses");
        assert.equal(response.status, 429);
        assert.match(response.headers.get("retry-after") ?? "", /^[1-9]\d*$/);
        assert.equal((await response.json() as { data: unknown }).data, null);
        assert.equal(reads, 0);
      } finally { strapi.db.connection.removeListener("query", observe); }
      assert.deepEqual(await snapshot(), before);
    });
  } finally { await runtime.close(); }
});

// docs/contract-gaps/lms-class-campus.md: classes carry their campus, and the campus filter narrows to it.
bothEngines("public classes carry their campus and honour the campus filter", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("lms_campus", { IDAMBOX_SEED_CSRM: "false" }, { dialect });
  try {
    const strapi = runtime.strapi;
    const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (input: { data: Record<string, unknown> }) => Promise<{ documentId: string }> };
    const template = await strapi.db.query("api::lms-class.lms-class").findOne({ where: { className: "LMS Development Class A" }, populate: { subjectLevel: true, academicPeriod: true } }) as
      { subjectLevel: { documentId: string }; academicPeriod: { documentId: string } };
    const north = await docs("api::lms-campus.lms-campus").create({ data: { name: "Campus test north" } });
    const south = await docs("api::lms-campus.lms-campus").create({ data: { name: "Campus test south" } });
    const base = { subjectLevel: template.subjectLevel.documentId, academicPeriod: template.academicPeriod.documentId };
    const one = await docs("api::lms-class.lms-class").create({ data: { ...base, className: "Campus class north", campus: north.documentId } });
    const two = await docs("api::lms-class.lms-class").create({ data: { ...base, className: "Campus class south", campus: south.documentId } });
    const loose = await docs("api::lms-class.lms-class").create({ data: { ...base, className: "Campus class unlinked" } });
    const read = async (query = "") => {
      const response = await runtime.request(`/api/v1/lms/public/classes${query}`);
      const body = await response.json() as { data: Record<string, unknown>[] };
      assert.equal(response.status, 200, JSON.stringify(body));
      validateLmsValue(LMS_SCHEMAS.LmsListPublicClassesResponse, body);
      return body.data;
    };
    await t.test("linked classes carry the campus id and nothing private; unlinked carry no campus field", async () => {
      const rows = await read();
      for (const row of rows) for (const key of Object.keys(row)) assert.ok(["documentId", "className", "campus"].includes(key), key);
      assert.deepEqual(rows.find(row => row.documentId === one.documentId), { documentId: one.documentId, className: "Campus class north", campus: north.documentId });
      assert.deepEqual(rows.find(row => row.documentId === two.documentId), { documentId: two.documentId, className: "Campus class south", campus: south.documentId });
      assert.deepEqual(rows.find(row => row.documentId === loose.documentId), { documentId: loose.documentId, className: "Campus class unlinked" });
    });
    await t.test("the campus filter returns only that campus's classes; unknown is empty; malformed is 400", async () => {
      assert.deepEqual(await read(`?campus=${north.documentId}`), [{ documentId: one.documentId, className: "Campus class north", campus: north.documentId }]);
      assert.deepEqual(await read(`?campus=${"a".repeat(24)}`), []);
      assert.equal((await runtime.request("/api/v1/lms/public/classes?campus=not-an-id")).status, 400);
    });
  } finally { await runtime.close(); }
});

test("database claims persist only HMAC keys and windows, never request addresses", async () => {
  const db = await limiterDatabase();
  try {
    const limiter = createPublicLimiter(db.host(db.first), { secret: "public-test-secret", now: () => Date.parse("2026-01-01T00:00:10Z") });
    await limiter.claimRead(peer("192.0.2.123", "198.51.100.111"));
    const rows = await db.first("buckets");
    assert.equal(rows.length, 1);
    assert.deepEqual(Object.keys(rows[0]).sort(), ["bucket_key", "count", "expires_at", "id", "window_start"]);
    assert.equal(rows[0].bucket_key, "c6dd38ca5172b02a133319fcd50e44f36d8bdf285f6804965a07e92bc5aaa8ec");
    assert.equal(rows[0].window_start, "2026-01-01T00:00:00.000Z");
    assert.equal(rows[0].expires_at, "2026-01-01T00:01:00.000Z");
    for (const value of ["192.0.2.123", "198.51.100.111", "public-test-secret"]) assert.equal(JSON.stringify(rows).includes(value), false);
  } finally { await db.close(); }
});

test("untrusted forwarded spoofing is ignored; exact trusted peers may supply only one hop", async () => {
  const db = await limiterDatabase();
  try {
    const options = { secret: "public-test-secret", now: () => 0 };
    const limiter = createPublicLimiter(db.host(db.first), options);
    for (let i = 0; i < 60; i++) await limiter.claimRead(peer("192.0.2.10", `198.51.100.${i}`));
    await assert.rejects(limiter.claimRead(peer("192.0.2.10", "203.0.113.1")), status(429));
    const trusted = createPublicLimiter(db.host(db.second), { ...options, trustedPeers: ["192.0.2.10"] });
    await trusted.claimRead(peer("192.0.2.10", "203.0.113.1"));
    await trusted.claimRead(peer("::ffff:192.0.2.10", "203.0.113.2"));
    assert.equal((await db.first("buckets")).length, 3);
    await assert.rejects(trusted.claimRead(peer("192.0.2.10", "198.51.100.1, 203.0.113.3")), status(503));
    await assert.rejects(trusted.claimRead(peer("192.0.2.10", "garbage")), status(503));
    assert.throws(() => createPublicLimiter(db.host(db.first), { ...options, trustedPeers: ["*"] }));
    assert.throws(() => createPublicLimiter(db.host(db.first), { ...options, trustedPeers: ["192.0.2.0/24"] }));
  } finally { await db.close(); }
});

test("exam-address budgets are per client address through a trusted peer and per peer otherwise", async () => {
  const db = await limiterDatabase();
  try {
    const options = { secret: "public-test-secret", now: () => Date.parse("2026-01-01T00:00:10Z") };
    // Distinct token hashes per call, so only the address dimension can refuse.
    const token = (batch: string, i: number) => `${batch}-${i}`.padEnd(64, "0");
    const trusted = createPublicLimiter(db.host(db.first), { ...options, trustedPeers: ["192.0.2.10"] });
    for (let i = 0; i < 240; i++) await trusted.claimExam(peer("192.0.2.10", "203.0.113.1"), token("a", i));
    await assert.rejects(trusted.claimExam(peer("192.0.2.10", "203.0.113.1"), token("a", 240)), status(429));
    await trusted.claimExam(peer("192.0.2.10", "203.0.113.2"), token("b", 0));
    const untrusted = createPublicLimiter(db.host(db.second), options);
    for (let i = 0; i < 240; i++) await untrusted.claimExam(peer("192.0.2.20", `198.51.100.${i % 200}`), token("c", i));
    await assert.rejects(untrusted.claimExam(peer("192.0.2.20", "203.0.113.9"), token("d", 0)), status(429));
  } finally { await db.close(); }
});

test("cleanup deletes only buckets strictly past their window end plus 24 hours", async () => {
  const db = await limiterDatabase();
  try {
    await db.first("buckets").insert([
      { bucket_key: "a".repeat(64), count: 1, window_start: "2025-12-30T23:58:00.000Z", expires_at: "2025-12-30T23:59:00.000Z" },
      { bucket_key: "b".repeat(64), count: 1, window_start: "2025-12-30T23:59:00.000Z", expires_at: "2025-12-31T00:00:00.000Z" },
      { bucket_key: "c".repeat(64), count: 1, window_start: "2026-01-01T00:00:00.000Z", expires_at: "2026-01-01T00:01:00.000Z" },
    ]);
    const limiter = createPublicLimiter(db.host(db.first), { secret: "public-test-secret", now: () => Date.parse("2026-01-01T00:00:00Z") });
    await limiter.claimRead(peer());
    const keys = (await db.first("buckets")).map(row => row.bucket_key);
    assert.equal(keys.includes("a".repeat(64)), false);
    assert.ok(keys.includes("b".repeat(64)));
    assert.ok(keys.includes("c".repeat(64)));
  } finally { await db.close(); }
});

test("missing bucket storage fails closed", async () => {
  const db = await limiterDatabase();
  try {
    await db.first.schema.dropTable("buckets");
    const limiter = createPublicLimiter(db.host(db.first), { secret: "public-test-secret" });
    await assert.rejects(limiter.claimRead(peer()), status(503));
  } finally { await db.close(); }
});

test("form budgets normalize contacts, roll back refused claims and reset at fixed UTC windows", async () => {
  const db = await limiterDatabase();
  try {
    assert.equal(normalizePublicContact("  Person@Example.TEST  "), "person@example.test");
    assert.equal(PUBLIC_FORM_IP_BUDGET.limit, 5);
    assert.equal(PUBLIC_FORM_CONTACT_BUDGET.limit, 3);
    let now = Date.parse("2026-01-01T00:00:00Z");
    const limiter = createPublicLimiter(db.host(db.first), { secret: "public-test-secret", now: () => now });
    for (let i = 0; i < 3; i++) await limiter.claimForm(peer(), "Person@Example.TEST");
    const before = await db.first("buckets");
    await assert.rejects(limiter.claimForm(peer(), " person@example.test "), status(429));
    await assert.rejects(limiter.claimForm(peer("192.0.2.11"), "PERSON@example.test"), status(429));
    assert.deepEqual(await db.first("buckets"), before, "contact refusal rolls back the preceding IP claim");
    await limiter.claimForm(peer(), "other@example.test");
    await limiter.claimForm(peer(), "another@example.test");
    await assert.rejects(limiter.claimForm(peer(), "third@example.test"), status(429));
    now += 15 * 60_000;
    await limiter.claimForm(peer(), "third@example.test");
    await assert.rejects(limiter.claimForm(peer(), "person@example.test"), status(429));
    now = Date.parse("2026-01-01T01:00:00Z");
    await limiter.claimForm(peer(), "person@example.test");
    assert.equal(JSON.stringify(await db.first("buckets")).includes("example.test"), false);
  } finally { await db.close(); }
});

test("production first use requires a server HMAC secret", async () => {
  const db = await limiterDatabase();
  const saved = { environment: process.env.NODE_ENV, secret: process.env.LMS_PUBLIC_RATE_LIMIT_SECRET };
  try {
    process.env.NODE_ENV = "production";
    delete process.env.LMS_PUBLIC_RATE_LIMIT_SECRET;
    assert.throws(() => createPublicLimiter(db.host(db.first)), /LMS_PUBLIC_RATE_LIMIT_SECRET is required/);
    assert.equal((await db.first("buckets")).length, 0);
  } finally {
    if (saved.environment === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = saved.environment;
    if (saved.secret === undefined) delete process.env.LMS_PUBLIC_RATE_LIMIT_SECRET; else process.env.LMS_PUBLIC_RATE_LIMIT_SECRET = saved.secret;
    await db.close();
  }
});

test("a bounded cleanup deletes at most one batch per claim, admits the claim and drains over later claims", async () => {
  const db = await limiterDatabase();
  try {
    await db.first("buckets").insert(Array.from({ length: 101 }, (_, index) => ({
      bucket_key: index.toString(16).padStart(64, "0"), count: 1,
      window_start: "2025-12-29T00:00:00.000Z", expires_at: "2025-12-29T00:01:00.000Z",
    })));
    const limiter = createPublicLimiter(db.host(db.first), { secret: "public-test-secret", now: () => Date.parse("2026-01-01T00:00:00Z") });
    await limiter.claimRead(peer());
    const afterFirst = await db.first("buckets");
    assert.equal(afterFirst.length, 2, "100 expired buckets are deleted, one stays, and the admitted claim is stored");
    assert.equal(afterFirst.filter(row => row.expires_at === "2025-12-29T00:01:00.000Z").length, 1);
    await limiter.claimRead(peer());
    const rows = await db.first("buckets");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].expires_at, "2026-01-01T00:01:00.000Z");
    assert.equal(rows[0].count, 2);
  } finally { await db.close(); }
});

test("concurrent connections cannot admit a 61st read, with or without the later unique index", async () => {
  const db = await limiterDatabase();
  try {
    for (const unique of [false, true]) {
      await db.first("buckets").delete();
      if (unique) await db.first.schema.alterTable("buckets", table => table.unique(["bucket_key"]));
      const options = { secret: "public-test-secret", now: () => 0 };
      const first = createPublicLimiter(db.host(db.first), options), second = createPublicLimiter(db.host(db.second), options);
      for (let i = 0; i < 59; i++) await first.claimRead(peer());
      const outcomes = await Promise.allSettled([first.claimRead(peer()), second.claimRead(peer())]);
      assert.equal(outcomes.filter(outcome => outcome.status === "fulfilled").length, 1);
      const rejected = outcomes.find(outcome => outcome.status === "rejected");
      assert.ok(rejected?.status === "rejected");
      status(429)(rejected.reason);
      const rows = await db.first("buckets");
      assert.equal(rows.length, 1);
      assert.equal(rows[0].count, 60);
    }
  } finally { await db.close(); }
});

test("selection controllers use the real Strapi bucket schema and never read domain data after limiter refusal", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsDomainRuntime("public_store");
  try {
    const { strapi } = runtime;
    await t.test("bounded JSON is replayed through the unchanged production body parser", async () => {
      const parser = strapi.middleware("strapi::body")({}, { strapi });
      assert.equal(typeof parser, "function");
      if (typeof parser !== "function") throw new Error("Body parser missing");
      for (const bytes of ["{}", JSON.stringify({ data: "x".repeat(16373) })]) {
        assert.ok(Buffer.byteLength(bytes) <= 16384);
        const req = Object.assign(new PassThrough(), { headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(bytes)) } });
        const ctx = { method: "POST", path: "/api/v1/lms/enrolments", req, request: { req, body: undefined },
          get: (name: string) => req.headers[name as keyof typeof req.headers] ?? "",
          is: (types: string | string[]) => Array.isArray(types) && types.includes("application/json") ? "application/json" : false };
        const context = ctx as unknown as Parameters<typeof parser>[0];
        const result = publicBody()(context, () => parser(context, async () => {}));
        req.end(bytes);
        await result;
        assert.deepEqual(ctx.request.body, JSON.parse(bytes));
        assert.equal(ctx.req, req, "the original transport is restored after parsing");
      }
    });
    const campus = await strapi.documents("api::lms-campus.lms-campus").create({ data: { name: "Public Campus", code: "PUB" } });
    // Minimal raw class fixture: selection must never traverse its private fields or relations.
    const metadata = strapi.db.metadata.get("api::lms-class.lms-class");
    const column = (name: string) => (metadata.attributes[name] as { columnName: string }).columnName;
    await strapi.db.getConnection(metadata.tableName).insert({
      [column("documentId")]: "a".repeat(24), [column("className")]: "Public Class",
      [column("description")]: "private-description", [column("zoomLink")]: "https://example.test/private-link",
    });
    const ctx = { ...peer(), query: {}, querystring: "", params: {}, request: { body: {} } };
    const campuses = await selectionController.listPublicCampuses(ctx);
    assert.deepEqual(campuses.data, [{ documentId: campus.documentId, name: "Public Campus" }]);
    validateLmsValue(LMS_SCHEMAS.LmsListPublicCampusesResponse, campuses);
    const classes = await selectionController.listPublicClasses(ctx);
    assert.deepEqual(classes.data, [{ documentId: "a".repeat(24), className: "Public Class" }]);
    validateLmsValue(LMS_SCHEMAS.LmsListPublicClassesResponse, classes);
    await assert.rejects(selectionController.listPublicCampuses({ ...ctx, query: { populate: "*" }, querystring: "populate=*" }), status(400));
    const bucket = "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket";
    const stored = await strapi.db.query(bucket).findMany({});
    assert.equal(stored.length, 1);
    assert.equal(stored[0].count, 2);
    assert.equal(JSON.stringify(stored).includes("192.0.2.10"), false);
    const snapshot = async () => Promise.all(Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::") && uid !== bucket)
      .map(async uid => [uid, await strapi.db.query(uid as UID.ContentType).count({})]));
    const before = await snapshot();
    await strapi.db.query(bucket).deleteMany({ where: {} });
    t.mock.method(Date, "now", () => Date.parse("2026-01-01T00:00:10Z"));
    const limiter = createPublicLimiter(strapi);
    for (let i = 0; i < 60; i++) await limiter.claimRead(ctx);
    let reads = 0;
    const observe = (query: { sql: string }) => { if (/select/i.test(query.sql) && /lms_campuses|lms_classes/.test(query.sql)) reads++; };
    strapi.db.connection.on("query", observe);
    try {
      await assert.rejects(selectionController.listPublicCampuses(ctx), status(429));
      await assert.rejects(selectionController.listPublicClasses(ctx), status(429));
      assert.equal(reads, 0);
      const bucketMetadata = strapi.db.metadata.get(bucket), tableName = bucketMetadata.tableName;
      bucketMetadata.tableName = "missing_public_buckets";
      try { await assert.rejects(selectionController.listPublicCampuses(ctx), status(503)); }
      finally { bucketMetadata.tableName = tableName; }
      assert.equal(reads, 0);
    } finally { strapi.db.connection.removeListener("query", observe); }
    assert.deepEqual(await snapshot(), before, "refusals change no domain records or audit events");
  } finally { t.mock.restoreAll(); await runtime.close(); }
});


test("public form bodies are bounded before parsing; unrelated methods and paths pass through", async () => {
  const middleware = publicBody();
  for (const scenario of [
    { method: "POST", path: "/api/v1/lms/enrolments", type: "application/json", length: "16385", bytes: 0, expected: 413 },
    { method: "POST", path: "/api/v1/lms/enrolments", type: "application/json", length: "", bytes: 16385, expected: 413 },
    { method: "POST", path: "/api/v1/lms/enrolments", type: "text/plain", length: "", bytes: 0, expected: 415 },
    { method: "POST", path: "/api/v1/lms/enrolments/", type: "application/json", length: "16385", bytes: 0, expected: 413 },
    { method: "POST", path: "/API/v1/LMS/Enrolments", type: "application/json", length: "", bytes: 16385, expected: 413 },
    { method: "POST", path: "/api/v1/information_systems/selected", type: "application/json", length: "20000", bytes: 20000, expected: 204 },
    { method: "PUT", path: "/api/v1/lms/enrolments", type: "text/plain", length: "20000", bytes: 20000, expected: 204 },
    { method: "POST", path: "/api/v1/lms/enrolments", type: "application/json; charset=utf-8", length: "16384", bytes: 16384, expected: 204 },
  ]) {
    const req = new PassThrough();
    const ctx = { ...scenario, req, request: { req }, status: 404, body: undefined,
      get: (name: string) => ({ "content-type": scenario.type, "content-length": scenario.length }[name.toLowerCase()] ?? "") };
    let parsed = false;
    const result = middleware(ctx as unknown as Parameters<typeof middleware>[0], async () => {
      parsed = true;
      const chunks = [];
      for await (const chunk of ctx.req) chunks.push(chunk);
      assert.equal(Buffer.concat(chunks).length, scenario.bytes);
      ctx.status = 204;
    });
    req.end(Buffer.alloc(scenario.bytes));
    await result;
    assert.equal(ctx.status, scenario.expected);
    assert.equal(parsed, scenario.expected === 204, "refusal precedes the parser and all downstream side effects");
  }
});


bothEngines("public buckets retain counts across runtime restart and enforce named uniqueness and cleanup", async dialect => {
  const runtime = await bootLmsDomainRuntime("public_restart", { dialect });
  const uid = "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket";
  try {
    const options = { secret: "restart-test-secret", now: () => Date.parse("2026-01-01T00:00:10Z") };
    const meta = runtime.strapi.db.metadata.get(uid);
    const indexes = await lmsDatabaseIndexes(runtime.strapi, meta.tableName);
    assert.ok(indexes.some(index => index.name === "lms_public_rate_limit_buckets_bucket_key_uq" && index.unique && index.complete));
    const first = createPublicLimiter(runtime.strapi, options);
    for (let i = 0; i < 59; i++) await first.claimRead(peer());
    await first.claimForm(peer(), " Person@Example.TEST ");
    const before = await runtime.strapi.db.query(uid).findMany({ orderBy: { id: "asc" } });
    await runtime.restart();
    assert.deepEqual(await runtime.strapi.db.query(uid).findMany({ orderBy: { id: "asc" } }), before);
    const restarted = createPublicLimiter(runtime.strapi, options);
    await restarted.claimRead(peer());
    await assert.rejects(restarted.claimRead(peer()), status(429));
    await restarted.claimForm(peer(), "person@example.test");
    await restarted.claimForm(peer(), "PERSON@EXAMPLE.TEST");
    await assert.rejects(restarted.claimForm(peer(), "person@example.test"), status(429));
    const later = createPublicLimiter(runtime.strapi, { ...options, now: () => Date.parse("2026-01-02T01:00:11Z") });
    await later.claimRead(peer());
    const remaining = await runtime.strapi.db.query(uid).findMany({});
    assert.equal(remaining.length, 1, "restart does not disable expired bucket cleanup");
    assert.equal(remaining[0].count, 1);
  } finally { await runtime.close(); }
});

bothEngines("independent limiter instances enforce read and form budgets over concurrent HTTP claims", async dialect => {
  const runtime = await bootLmsDomainRuntime("public_concurrent", { dialect });
  const options = { secret: "concurrent-test-secret", now: () => Date.parse("2026-01-01T00:00:10Z") };
  const connections = [0, 1].map(() => knex({ ...runtime.strapi.db.connection.client.config, pool: { min: 0, max: 1 } }));
  const limiters = connections.map(connection => createPublicLimiter({ db: {
    connection, metadata: runtime.strapi.db.metadata, dialect: runtime.strapi.db.dialect,
    getSchemaName: () => runtime.strapi.db.getSchemaName(),
    getConnection: (table: string) => {
      const schema = runtime.strapi.db.getSchemaName();
      return schema ? connection(table).withSchema(schema) : connection(table);
    },
  } } as unknown as LimiterHost, options));
  const server = createServer(async (req, res) => {
    const ctx = { req, get: (key: string) => String(req.headers[key.toLowerCase()] ?? ""), set: (key: string, value: string) => res.setHeader(key, value) };
    try {
      const limiter = limiters[req.url?.includes("second") ? 1 : 0];
      if (req.url?.includes("form")) await limiter.claimForm(ctx, ctx.get("x-test-contact") || " Person@Example.TEST ");
      else await limiter.claimRead(ctx);
      res.statusCode = 204;
    } catch (error) { res.statusCode = (error as { status: number }).status; }
    res.end();
  });
  try {
    await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const claim = (route: string, contact = " Person@Example.TEST ") => new Promise<number>((resolve, reject) => {
      const req = httpRequest(`http://127.0.0.1:${address.port}/${route}`, { headers: { "x-test-contact": contact } }, res => {
        res.resume();
        if (res.statusCode === 429) assert.match(String(res.headers["retry-after"]), /^[1-9]\d*$/);
        res.on("end", () => resolve(res.statusCode!));
      });
      req.on("error", reject); req.end();
    });
    // Race the first insert as well as the final available slot.
    assert.deepEqual(await Promise.all([claim("first"), claim("second")]), [204, 204]);
    for (let i = 0; i < 57; i++) assert.equal(await claim("first"), 204);
    assert.deepEqual((await Promise.all([claim("first"), claim("second")])).sort(), [204, 429]);
    assert.equal(await claim("form/first"), 204);
    assert.equal(await claim("form/second", "person@example.test"), 204);
    assert.deepEqual((await Promise.all([claim("form/first"), claim("form/second")])).sort(), [204, 429]);
    assert.equal(await claim("form/first", "second@example.test"), 204);
    assert.deepEqual((await Promise.all([
      claim("form/first", "third@example.test"), claim("form/second", "fourth@example.test"),
    ])).sort(), [204, 429], "the IP budget also admits only one final concurrent claim");
  } finally {
    if (server.listening) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await Promise.all(connections.map(connection => connection.destroy()));
    await runtime.close();
  }
});


test("a chunked public form is refused at the bound without waiting for end of body", async () => {
  const req = new PassThrough();
  const ctx = { method: "POST", path: "/api/v1/lms/enrolments", req, request: { req }, status: 404,
    get: (name: string) => name === "content-type" ? "application/json" : "" };
  let downstream = 0;
  const result = publicBody()(ctx as unknown as Parameters<ReturnType<typeof publicBody>>[0], async () => { downstream++; });
  req.write(Buffer.alloc(16384));
  req.write("x");
  await result;
  assert.equal(ctx.status, 413);
  assert.equal(downstream, 0);
  assert.equal(req.writableEnded, false, "the client has not finished sending the request");
  req.end();
});
