import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import { importDomainCounts } from "./helpers/lms-import-domain-counts";

const PREVIEW = "api::lms-import-preview.lms-import-preview";
bothEngines("private preview cleanup retains evidence and respects age, disable and restart", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("import_cleanup", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const cleanup = f.load("lms/admin/imports/cleanup") as typeof import("../src/lms/admin/imports/cleanup");
  await cleanup.stopImportPreviewCleanup(host);
  const previews = f.load("lms/admin/imports/preview") as typeof import("../src/lms/admin/imports/preview");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const person = await f.serviceAdministrator("Administrator One", "cleanup-owner@example.test");
  let sequence = 0;
  const preview = async () => {
    const n = ++sequence;
    const actor = await auditActor(host, person.documentId, modules, "POST:/api/v1/lms/admin/imports/preview");
    const p = (await previews.previewImport(host, actor, { requestId: randomUUID(), kind: "STUDENTS" },
      Buffer.from(`studentKey,firstName,lastName,email,campusId\ns1,Cleanup,${n},cleanup-${n}@example.test,${f.campus.documentId}`))).data;
    return host.db.query(PREVIEW).findOne({ where: { documentId: p.documentId } });
  };
  const now = new Date(), cutoff = now.getTime() - cleanup.IMPORT_RETENTION_MS;
  try {
    await t.test("private preview direct, bulk, Content Manager and inverse paths preserve rows and evidence", async () => {
      const row = await preview();
      const snapshot = async () => ({
        previews: await host.db.query(PREVIEW).findMany({ populate: ["actor"], orderBy: { id: "asc" } }),
        events: await host.db.query("api::lms-event-log.lms-event-log").findMany({ orderBy: { id: "asc" } }),
        domain: await importDomainCounts(host),
      });
      const before = await snapshot();
      const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
      for (const write of [
        () => host.documents(PREVIEW).create({ data: { kind: "STUDENTS" } } as never),
        () => host.documents(PREVIEW).update({ documentId: row.documentId, data: { status: "COMMITTED" } } as never),
        () => host.documents(PREVIEW).delete({ documentId: row.documentId }),
        () => host.db.query(PREVIEW).create({ data: { ...row, id: undefined, documentId: undefined } }),
        () => host.db.query(PREVIEW).update({ where: { id: row.id }, data: { status: "COMMITTED" } }),
        () => host.db.query(PREVIEW).delete({ where: { id: row.id } }),
        () => host.db.query(PREVIEW).createMany({ data: [row] } as never),
        () => host.db.query(PREVIEW).updateMany({ where: {}, data: { status: "COMMITTED" } }),
        () => host.db.query(PREVIEW).deleteMany({ where: {} }),
        ...["attachRelations", "updateRelations", "deleteRelations"].map(method => () => manager[method](PREVIEW, row.id, { actor: person.id })),
      ]) {
        await assert.rejects(write, /LMS_(IMPORT_PREVIEW|BULK)_WRITE_FORBIDDEN/);
        assert.equal(isDeepStrictEqual(await snapshot(), before), true, "Refused bypass preserves private state and evidence");
      }
      // There must be no writable inverse actor relation that can avoid the preview guard.
      for (const schema of Object.values(host.contentTypes)) for (const attribute of Object.values(schema.attributes)) {
        const relation = attribute as { target?: string; mappedBy?: string; inversedBy?: string };
        assert.equal(relation.target === PREVIEW && Boolean(relation.mappedBy ?? relation.inversedBy), false);
      }
      await host.requestContext.run({ path: `/content-manager/collection-types/${PREVIEW}`, state: {} } as never, async () => {
        await assert.rejects(host.documents(PREVIEW).findMany({}), { status: 404 });
        await assert.rejects(host.documents(PREVIEW).findOne({ documentId: row.documentId }), { status: 404 });
        await assert.rejects(host.documents(PREVIEW).update({ documentId: row.documentId, data: { status: "COMMITTED" } } as never), { status: 404 });
      });
      assert.equal(isDeepStrictEqual(await snapshot(), before), true, "Content Manager reads preserve private state and evidence");
    });
    await t.test("strict creation/commit boundaries, expired TTL independence, retained summary and idempotence", async () => {
      const old = [];
      for (const status of ["READY", "INVALID", "EXPIRED"]) {
        const row = await preview(); await f.inject(PREVIEW, row, { status, createdAt: new Date(cutoff - 1) }); old.push(row);
      }
      const boundary = await preview(), recent = await preview(), committed = await preview(), committedBoundary = await preview();
      await f.inject(PREVIEW, boundary, { createdAt: new Date(cutoff) });
      await f.inject(PREVIEW, recent, { createdAt: new Date(now.getTime() - 31 * 60_000), expiresAt: new Date(now.getTime() - 60_000) });
      const summary = { previewId: committed.documentId, kind: "STUDENTS", createdIds: ["a".repeat(24)], createdCount: 1, requestId: randomUUID() };
      await f.inject(PREVIEW, committed, { status: "COMMITTED", committedAt: new Date(cutoff - 1), commitSummary: JSON.stringify(summary) });
      await f.inject(PREVIEW, committedBoundary, { status: "COMMITTED", createdAt: new Date(cutoff - 1000), committedAt: new Date(cutoff) });
      const snapshot = await host.db.query(PREVIEW).findOne({ where: { id: committed.id }, populate: ["actor"] });
      const events = await host.db.query("api::lms-event-log.lms-event-log").findMany({ orderBy: { id: "asc" } });
      assert.deepEqual(await cleanup.cleanupImportPreviews(host, now), { removed: 3, purged: 1 });
      for (const row of old) {
        assert.equal(await host.db.query(PREVIEW).findOne({ where: { id: row.id } }), null);
        const attr = host.db.metadata.get(PREVIEW).attributes.actor as unknown as { joinTable: { name: string; joinColumn: { name: string } } };
        assert.equal((await host.db.connection(attr.joinTable.name).where(attr.joinTable.joinColumn.name, row.id)).length, 0);
      }
      for (const row of [boundary, recent, committedBoundary]) assert.ok((await host.db.query(PREVIEW).findOne({ where: { id: row.id } })).normalizedRows.length);
      const purged = await host.db.query(PREVIEW).findOne({ where: { id: committed.id }, populate: ["actor"] });
      assert.deepEqual(purged, { ...snapshot, normalizedRows: [], diagnostics: [] });
      assert.deepEqual(purged.commitSummary, summary);
      assert.deepEqual(await host.db.query("api::lms-event-log.lms-event-log").findMany({ orderBy: { id: "asc" } }), events);
      assert.deepEqual(await cleanup.cleanupImportPreviews(host, now), { removed: 0, purged: 0 });
      await assert.rejects(host.documents(PREVIEW).update({ documentId: committed.documentId, data: { normalizedRows: [] } } as never));
      await assert.rejects(host.db.query(PREVIEW).delete({ where: { id: recent.id } }));
      await assert.rejects(host.db.query(PREVIEW).updateMany({ where: {}, data: { diagnostics: [] } }));
    });
    await t.test("keyset cleanup crosses a batch and rollback preserves both preview and owner link", async () => {
      const row = await preview();
      const meta = host.db.metadata.get(PREVIEW), attr = meta.attributes.actor as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } };
      const col = (key: string) => (meta.attributes[key] as { columnName: string }).columnName;
      // Trusted database fixtures preserve the real preview shape and owner, without 501 upload/audit requests.
      const raw = await host.db.connection(meta.tableName).where(col("id"), row.id).first();
      delete raw[col("id")];
      const ids: number[] = [];
      for (let n = 0; n < 501; n++) {
        const documentId = randomUUID().replace(/-/g, "").slice(0, 24);
        const records = await host.db.connection(meta.tableName).insert({ ...raw, [col("documentId")]: documentId,
          [col("createdAt")]: new Date(cutoff - 1), [col("updatedAt")]: new Date(now), [col("expiresAt")]: new Date(now) }).returning(col("id"));
        const id = Number(records[0][col("id")]); ids.push(id);
        await host.db.connection(attr.joinTable.name).insert({ [attr.joinTable.joinColumn.name]: id, [attr.joinTable.inverseJoinColumn.name]: person.id });
      }
      const target = await preview(); await f.inject(PREVIEW, target, { createdAt: new Date(cutoff - 1) });
      const snapshot = await host.db.query(PREVIEW).findOne({ where: { id: target.id }, populate: ["actor"] });
      type Callback = (context: { trx: import("knex").Knex.Transaction }) => Promise<unknown>;
      const original = host.db.transaction.bind(host.db) as (callback: Callback) => Promise<unknown>;
      const mock = t.mock.method(host.db, "transaction", (async (callback: Callback) => original(async context => {
        const result = await callback(context);
        if (!await context.trx(meta.tableName).where(col("id"), target.id).first()) throw new Error("CLEANUP_ROLLBACK");
        return result;
      })) as typeof host.db.transaction);
      try { await assert.rejects(cleanup.cleanupImportPreviews(host, now), /CLEANUP_ROLLBACK/); }
      finally { mock.mock.restore(); }
      assert.deepEqual(await host.db.query(PREVIEW).findOne({ where: { id: target.id }, populate: ["actor"] }), snapshot);
      assert.equal(await host.db.query(PREVIEW).count({ where: { id: { $in: ids } } }), 0);
      assert.deepEqual(await cleanup.cleanupImportPreviews(host, now), { removed: 1, purged: 0 });
      assert.equal(await host.db.query(PREVIEW).findOne({ where: { id: target.id } }), null);
    });
    await t.test("disabled sweep preserves tables/content and enabled restart resumes cleanup", async () => {
      const row = await preview(); await f.inject(PREVIEW, row, { createdAt: new Date(cutoff - 1) });
      const saved = await host.db.query(PREVIEW).findOne({ where: { id: row.id } });
      process.env.IDAMBOX_APP_LMS_ENABLED = "false";
      assert.deepEqual(await cleanup.cleanupImportPreviews(host, now), { removed: 0, purged: 0 });
      cleanup.startImportPreviewCleanup(host); await cleanup.stopImportPreviewCleanup(host);
      assert.deepEqual(await host.db.query(PREVIEW).findOne({ where: { id: row.id } }), saved);
      f.restore();
      const disabled = await runtime.restart();
      assert.ok(disabled.contentTypes[PREVIEW]);
      assert.deepEqual(await disabled.db.query(PREVIEW).findOne({ where: { id: row.id } }), saved);
      process.env.IDAMBOX_APP_LMS_ENABLED = "true";
      const restarted = await runtime.restart();
      const load = (name: string) => require(require("node:path").join(restarted.dirs.dist.root, `src/${name}.js`));
      await load("lms/admin/imports/cleanup").stopImportPreviewCleanup(restarted);
      await load("lms/admin/imports/cleanup").cleanupImportPreviews(restarted, now);
      assert.equal(await restarted.db.query(PREVIEW).findOne({ where: { id: row.id } }), null);
      assert.ok(restarted.contentTypes[PREVIEW]);
    });
  } finally { f.restore(); await runtime.close(); }
});
