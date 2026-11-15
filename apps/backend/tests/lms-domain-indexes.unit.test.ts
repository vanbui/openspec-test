import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { LMS_QUERY_INDEXES, ensureLmsIndexes } from "../src/bootstrap/ensure-lms-indexes";
import { LMS_CONTENT_TYPE_SCHEMA_PATHS } from "../src/lms/model/uids";

// Compiled to .tmp/tests-dist/tests.
const repoRoot = path.resolve(__dirname, "..", "..", "..", "..", "..");

/** The record's "Retained (exactly six)" table: index name, table and columns. */
function retainedFromRecord(): [string, string, string[]][] {
  const record = readFileSync(path.join(repoRoot, "docs", "contract-gaps", "lms-domain-invariants-indexes.md"), "utf8").replace(/\r\n/g, "\n");
  const section = record.slice(record.indexOf("Retained (exactly six):"), record.indexOf("Dropped source indexes"));
  return section.split("\n").filter((line) => /^\| `lms_/.test(line)).map((line) => {
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const names = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
    return [names(cells[0])[0], names(cells[1])[0], names(cells[2])];
  });
}
const snake = (value: string) => value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

test("LMS_QUERY_INDEXES equals the record's retained list exactly", () => {
  const record = retainedFromRecord();
  assert.equal(record.length, 6);
  assert.deepEqual(LMS_QUERY_INDEXES.map((entry) => entry.name), record.map(([name]) => name));
  for (const [index, [name, table, columns]] of record.entries()) {
    const entry = LMS_QUERY_INDEXES[index];
    const schemaPath = (LMS_CONTENT_TYPE_SCHEMA_PATHS as Record<string, string>)[entry.uid];
    assert.equal((JSON.parse(readFileSync(path.join(repoRoot, schemaPath), "utf8")) as { collectionName: string }).collectionName, table, name);
    assert.deepEqual(entry.attributes.map(snake), columns, name);
  }
  for (const dropped of ["whs_cron_scan_idx", "questionattempt_student_question_attempted_idx", "eventlog_user_id_id_idx"]) {
    assert.ok(!LMS_QUERY_INDEXES.some((entry) => entry.name === dropped));
  }
});

test("every index name is at most 63 bytes, unique, and states its retained query", () => {
  assert.equal(new Set(LMS_QUERY_INDEXES.map((entry) => entry.name)).size, LMS_QUERY_INDEXES.length);
  for (const entry of LMS_QUERY_INDEXES) {
    assert.ok(Buffer.byteLength(entry.name, "utf8") <= 63, entry.name);
    assert.ok(entry.retainedQuery.trim().length > 0, entry.name);
  }
});

test("a non-PostgreSQL dialect touches nothing at all", async () => {
  const strapi = { db: new Proxy({ dialect: { client: "sqlite" } }, { get: (target, key) => {
    if (key === "dialect") return target.dialect;
    throw new Error(`unexpected db access: ${String(key)}`);
  } }) };
  await ensureLmsIndexes(strapi as never);
});
