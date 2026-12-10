import assert from "node:assert/strict";
import path from "node:path";

import { createDisposableDatabase } from "./helpers/lms-disposable-database";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

// Compiled to .tmp/tests-dist/tests; the bootstrap is called from the build the backend loaded.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const served = () => require(path.join(backendDir, "dist", "src", "bootstrap", "ensure-lms-indexes.js")) as typeof import("../src/bootstrap/ensure-lms-indexes");
type Strapi = Awaited<ReturnType<typeof bootLmsDomainRuntime>>["strapi"];

/** Every index definition on the LMS tables, from pg_indexes, in a stable order. */
async function lmsIndexes(strapi: Strapi): Promise<{ indexname: string; indexdef: string }[]> {
  const result = await strapi.db.connection.raw("SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = ? AND tablename LIKE 'lms\\_%' ORDER BY indexname",
    [strapi.db.getSchemaName() || "public"]) as { rows: { indexname: string; indexdef: string }[] };
  return result.rows;
}

bothEngines("LMS query indexes", async (dialect, t) => {
  const database = await createDisposableDatabase(backendDir, "domain_indexes", dialect === "sqlite" ? {} : process.env);
  let booted: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  try {
    const environment = { IDAMBOX_APP_LMS_ENABLED: dialect === "postgres" ? "false" : "true" };
    booted = await bootLmsDomainRuntime("domain_indexes", { dialect, database, environment });
    const strapi = booted.strapi;

    if (dialect === "sqlite") {
      await t.test("SQLite issues no SQL", async () => {
        const statements: string[] = [];
        const listener = (query: { sql: string }) => statements.push(query.sql);
        strapi.db.connection.on("query", listener);
        try { await served().ensureLmsIndexes(strapi as never); } finally { strapi.db.connection.removeListener("query", listener); }
        assert.deepEqual(statements, []);
      });
      return;
    }

    await t.test("first boot creates", async () => {
      for (const entry of served().LMS_QUERY_INDEXES) {
        const layout = served().lmsQueryIndexLayout(strapi as never, entry);
        const index = (await lmsIndexes(strapi)).find((row) => row.indexname === entry.name);
        assert.ok(index, entry.name);
        assert.match(index.indexdef, new RegExp(`^CREATE INDEX ${entry.name} ON \\S+\\.${layout.table} USING btree \\(${layout.columns.join(", ")}\\)$`));
      }
      assert.deepEqual(served().lmsQueryIndexLayout(strapi as never, served().LMS_QUERY_INDEXES[0]), { table: "lms_writing_submissions", columns: ["submitted_at"] });
    });

    await t.test("second boot changes nothing", async () => {
      const before = await lmsIndexes(booted!.strapi);
      await booted!.close();
      booted = await bootLmsDomainRuntime("domain_indexes", { dialect, database, environment });
      assert.deepEqual(await lmsIndexes(booted.strapi), before);
    });

    await t.test("with LMS disabled every retained index is still ensured", async () => {
      assert.equal(process.env.IDAMBOX_APP_LMS_ENABLED, "false");
      const names = (await lmsIndexes(booted!.strapi)).map((row) => row.indexname);
      for (const entry of served().LMS_QUERY_INDEXES) assert.ok(names.includes(entry.name), entry.name);
      assert.equal(served().LMS_QUERY_INDEXES.length, 10);
    });

    await t.test("an approved name on other columns refuses with LMS_INDEX_DEFINITION_MISMATCH and stays in place", async () => {
      const strapi = booted!.strapi;
      const schema = strapi.db.getSchemaName() || "public";
      const entry = served().LMS_QUERY_INDEXES.find((candidate) => candidate.name === "lms_classes_window_idx")!;
      const { table } = served().lmsQueryIndexLayout(strapi as never, entry);
      await strapi.db.connection.raw("DROP INDEX ??.??", [schema, entry.name]);
      await strapi.db.connection.raw("CREATE INDEX ?? ON ??.?? (??)", [entry.name, schema, table, "class_name"]);
      const before = await lmsIndexes(strapi);
      await assert.rejects(served().ensureLmsIndexes(strapi as never), /LMS_INDEX_DEFINITION_MISMATCH/);
      assert.deepEqual(await lmsIndexes(strapi), before);
      await strapi.db.connection.raw("DROP INDEX ??.??", [schema, entry.name]);
      await served().ensureLmsIndexes(strapi as never);
    });

    await t.test("two concurrent runs end with each index once and both succeed", async () => {
      const strapi = booted!.strapi;
      const schema = strapi.db.getSchemaName() || "public";
      for (const entry of served().LMS_QUERY_INDEXES) await strapi.db.connection.raw("DROP INDEX IF EXISTS ??.??", [schema, entry.name]);
      // The pool hands each run its own connection, so the creates genuinely race.
      const results = await Promise.allSettled([served().ensureLmsIndexes(strapi as never), served().ensureLmsIndexes(strapi as never)]);
      assert.deepEqual(results.map((result) => result.status), ["fulfilled", "fulfilled"], JSON.stringify(results));
      const names = (await lmsIndexes(strapi)).map((row) => row.indexname);
      for (const entry of served().LMS_QUERY_INDEXES) assert.equal(names.filter((name) => name === entry.name).length, 1, entry.name);
    });
  } finally {
    try { await booted?.close(); } finally { await database.cleanup(); }
  }
});
