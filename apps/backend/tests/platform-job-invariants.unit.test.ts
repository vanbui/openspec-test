import assert from "node:assert/strict";
import test from "node:test";
import { scopedJobDedupeKey } from "../src/platform/jobs/contracts";

test("the approved tuple encoding produces the exact lowercase SHA-256", () => {
  assert.equal(scopedJobDedupeKey("iam", "keycloak-sync", "u1"),
    "bd21f2303d5cf574ff7fc9c57e4966a5bf03548fa615fc903ac95d7d95ca9c4b");
  // Approved UTF-8 tuple bytes: 3:iam2:é4:🔒.
  assert.equal(scopedJobDedupeKey("iam", "é", "🔒"),
    "a9ed88f92061a63546ea7f65af44fb8a71a27ef41a9a8e0919473b7dfcec76d2");
});

import { assertJobRecord, JOB_INTEGER_MAX } from "../src/platform/jobs/contracts";

function pending(overrides: Record<string, unknown> = {}) {
  return { application: "iam", type: "keycloak-sync", dedupeKey: "u1",
    scopedDedupeKey: "bd21f2303d5cf574ff7fc9c57e4966a5bf03548fa615fc903ac95d7d95ca9c4b",
    payload: {}, payloadVersion: 1, status: "pending", attempts: 0, maxAttempts: 10,
    generation: 1, nextAttemptAt: "2099-01-01T00:00:00.000Z", ...overrides };
}
const owner = "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c";
const timestamp = "2099-01-01T00:01:00.000Z";

test("raw UTF-8 lengths, delimiters and case never alias unrelated tuples", () => {
  assert.notEqual(scopedJobDedupeKey("iam", "a:b", "c"), scopedJobDedupeKey("iam", "a", "b:c"));
  assert.notEqual(scopedJobDedupeKey("iam", "type", "é"), scopedJobDedupeKey("iam", "type", "e\u0301"));
  assert.notEqual(scopedJobDedupeKey("iam", "type", "u1"), scopedJobDedupeKey("lms", "type", "u1"));
  assert.notEqual(scopedJobDedupeKey("iam", "type", "u1"), scopedJobDedupeKey("iam", "Type", "u1"));
});

test("valid pending, processing and all terminal histories are accepted at integer bounds", () => {
  assert.doesNotThrow(() => assertJobRecord(pending({ generation: JOB_INTEGER_MAX, payloadVersion: JOB_INTEGER_MAX })));
  assert.doesNotThrow(() => assertJobRecord(pending({ status: "processing", attempts: 10, leaseOwner: owner, leaseExpiresAt: timestamp })));
  for (const status of ["completed", "cancelled", "dead-letter"]) {
    assert.doesNotThrow(() => assertJobRecord(pending({ status, attempts: 10, completedAt: timestamp })));
  }
});

for (const [name, overrides] of Object.entries({
  "wrong stored hash": { scopedDedupeKey: "a".repeat(64) },
  "uppercase stored hash": { scopedDedupeKey: pending().scopedDedupeKey.toUpperCase() },
  "unknown owner": { application: "unknown" }, "empty type": { type: "" },
  "oversize type": { type: "x".repeat(121) }, "oversize dedupe": { dedupeKey: "x".repeat(256) },
  "missing payload": { payload: undefined }, "non-JSON payload": { payload: { n: NaN } },
  "payload byte overflow": { payload: "é".repeat(32768) }, "zero version": { payloadVersion: 0 },
  "negative attempts": { attempts: -1 }, "fractional attempts": { attempts: 0.5 },
  "attempt overflow": { attempts: 11 }, "exhausted pending": { attempts: 10 },
  "zero maximum": { maxAttempts: 0 }, "maximum overflow": { maxAttempts: 101 },
  "zero generation": { generation: 0 }, "generation overflow": { generation: JOB_INTEGER_MAX + 1 },
  "unsafe generation": { generation: Number.MAX_SAFE_INTEGER + 1 },
  "invalid due date": { nextAttemptAt: "tomorrow" }, "infinite due date": { nextAttemptAt: Infinity },
  "nonexistent UTC day": { nextAttemptAt: "2099-02-31T00:00:00.000Z" },
  "unknown status": { status: "retrying" }, "pending lease": { leaseOwner: owner },
  "pending expiry": { leaseExpiresAt: timestamp }, "pending completion": { completedAt: timestamp },
  "processing without owner": { status: "processing", leaseExpiresAt: timestamp },
  "processing without expiry": { status: "processing", leaseOwner: owner },
  "invalid lease UUID": { status: "processing", leaseOwner: "owner", leaseExpiresAt: timestamp },
  "processing completion": { status: "processing", leaseOwner: owner, leaseExpiresAt: timestamp, completedAt: timestamp },
  "terminal without timestamp": { status: "completed" },
  "terminal with lease": { status: "cancelled", completedAt: timestamp, leaseOwner: owner },
  "premature dead-letter": { status: "dead-letter", completedAt: timestamp, attempts: 9 },
  "oversize user key": { userDocumentId: "u".repeat(25) },
  "raw error body": { lastErrorCode: "remote error: private body" },
})) {
  test(`refuses ${name} without echoing data`, () => {
    assert.throws(() => assertJobRecord(pending(overrides)), /^Error: JOB_(INVALID_RECORD|SCOPED_DEDUPE_KEY_MISMATCH)$/);
  });
}

test("payload size is measured in UTF-8 bytes including JSON syntax", () => {
  assert.doesNotThrow(() => assertJobRecord(pending({ payload: "é".repeat(32767) })));
});

import type { Core } from "@strapi/strapi";
import { ensureJobDatabaseInvariants } from "../src/platform/jobs/database-invariants";

// Database boundary double: no rows, metadata with deliberately non-default physical names,
// and the SQLite catalog/DDL surface. Runtime tests exercise the same entry point on both engines.
function databaseBoundary(creation: "normal" | "race" | "unrelated-failure" | "missing" | "partial" | "wrong-columns" | "wrong-uniqueness") {
  type Index = { name: string; columns: string[]; unique: number; partial: number };
  const catalog = new Map<string, Index[]>();
  const attributes = Object.fromEntries(["id", "documentId", "application", "type", "dedupeKey", "scopedDedupeKey", "payload",
    "payloadVersion", "status", "attempts", "maxAttempts", "generation", "nextAttemptAt", "leaseOwner", "leaseExpiresAt",
    "completedAt", "lastErrorCode", "userDocumentId"].map((name) => [name, { columnName: `physical_${name}` }]));
  const job = { tableName: "custom_jobs", attributes: { ...attributes, idamboxUser: { type: "relation", joinTable: {
    name: "custom_binding", joinColumn: { name: "work_id", referencedColumn: "physical_id" },
    inverseJoinColumn: { name: "person_id", referencedColumn: "physical_id" },
  } } } };
  const emptyQuery = () => {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "groupBy", "havingRaw", "leftJoin", "where", "orderBy", "limit"]) builder[method] = () => builder;
    builder.first = async () => undefined;
    builder.then = (resolve: (value: unknown[]) => unknown) => Promise.resolve([]).then(resolve);
    return builder;
  };
  const host = { db: {
    dialect: { client: "sqlite" },
    metadata: { get: (uid: string) => uid === "api::idambox-job.idambox-job" ? job : { tableName: "custom_users", attributes } },
    getConnection: emptyQuery,
    connection: { raw: async (sql: string, [name]: string[]) => {
      if (sql.startsWith("PRAGMA index_list")) return catalog.get(name) ?? [];
      const index = [...catalog.values()].flat().find((value) => value.name === name);
      return index?.columns.map((column) => ({ name: column, key: 1, coll: "BINARY" })) ?? [];
    } },
    getSchemaConnection: () => ({ alterTable: async (table: string, build: (builder: unknown) => void) => {
      const add = (columns: string[], name: string, unique: number) => {
        const values = catalog.get(table) ?? [];
        values.push({ name, columns: creation === "wrong-columns" ? ["another_column"] : columns,
          unique: creation === "wrong-uniqueness" ? 0 : unique, partial: creation === "partial" ? 1 : 0 });
        catalog.set(table, values);
      };
      if (creation !== "missing") build({
        unique: (columns: string[], options: { indexName: string }) => add(columns, options.indexName, 1),
        index: (columns: string[], name: string) => add(columns, name, 0),
      });
      if (creation !== "normal") throw Object.assign(new Error(creation === "unrelated-failure" ? "disk unavailable" : "index concurrent already exists"),
        { code: creation === "unrelated-failure" ? "SQLITE_IOERR" : "SQLITE_ERROR" });
    } }),
  } } as unknown as Pick<Core.Strapi, "db">;
  return host;
}

test("metadata-resolved indexes install on a clean database and accept verified equivalent concurrent creation", async () => {
  await ensureJobDatabaseInvariants(databaseBoundary("normal"));
  await ensureJobDatabaseInvariants(databaseBoundary("race"));
});
for (const scenario of ["unrelated-failure", "missing", "partial", "wrong-columns", "wrong-uniqueness"] as const) {
  test(`index creation fails closed for ${scenario}`, async () => {
    await assert.rejects(ensureJobDatabaseInvariants(databaseBoundary(scenario)), /JOB_DATABASE_INDEX_(CREATION_FAILED|CONFLICT)/);
  });
}
