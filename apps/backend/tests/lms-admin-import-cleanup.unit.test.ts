import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { cleanupImportPreviews, IMPORT_RETENTION_MS, previewCleanupAction, startImportPreviewCleanup, stopImportPreviewCleanup } from "../src/lms/admin/imports/cleanup";

const now = new Date("2030-01-03T00:00:00.000Z"), boundary = now.getTime() - IMPORT_RETENTION_MS;
test("preview retention has strict 24-hour boundaries independent of commit TTL", () => {
  for (const status of ["READY", "INVALID", "EXPIRED"]) {
    assert.equal(previewCleanupAction({ status, createdAt: new Date(boundary - 1), committedAt: null }, now), "delete");
    for (const age of [boundary, boundary + 1, now.getTime() - 31 * 60_000])
      assert.equal(previewCleanupAction({ status, createdAt: new Date(age), committedAt: null }, now), null);
  }
  for (const committedAt of [new Date(boundary - 1), boundary - 1, new Date(boundary - 1).toISOString()])
    assert.equal(previewCleanupAction({ status: "COMMITTED", createdAt: now, committedAt }, now), "purge");
  for (const committedAt of [null, "invalid", new Date(boundary), now])
    assert.equal(previewCleanupAction({ status: "COMMITTED", createdAt: new Date(0), committedAt }, now), null);
  assert.equal(previewCleanupAction({ status: "unknown", createdAt: new Date(0), committedAt: null }, now), null);
});

test("disabled LMS touches no tables, starts no timer and leaves stop idempotent", async t => {
  const prior = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "false";
  const host = { get db() { throw new Error("DATABASE_TOUCHED"); } } as unknown as Core.Strapi;
  const timer = t.mock.method(globalThis, "setInterval", () => { throw new Error("TIMER_STARTED"); });
  try {
    startImportPreviewCleanup(host);
    assert.deepEqual(await cleanupImportPreviews(host), { removed: 0, purged: 0 });
    await stopImportPreviewCleanup(host); await stopImportPreviewCleanup(host);
    assert.equal(timer.mock.callCount(), 0);
  } finally { if (prior === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = prior; }
});

test("one boot/daily sweep, no overlap, disable recheck, stop drains and restart schedules once", async t => {
  const prior = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "true";
  let release!: () => void, selections = 0;
  const pending = new Promise<never[]>(resolve => { release = () => resolve([]); });
  const chain = { where: (..._args: unknown[]) => chain, orderBy: () => chain, limit: () => chain,
    select: () => { selections++; return pending; } };
  const attributes = Object.fromEntries(["id", "status", "createdAt", "committedAt", "normalizedRows", "diagnostics", "actor"].map(name => [name, { columnName: name }]));
  const host = { db: { inTransaction: () => false, metadata: { get: () => ({ tableName: "previews", attributes }) }, connection: () => chain }, log: { warn: () => {} } } as unknown as Core.Strapi;
  let tick!: () => void;
  const timer = { unref: () => {} };
  const scheduled = t.mock.method(globalThis, "setInterval", ((fn: () => void, ms: number) => { assert.equal(ms, IMPORT_RETENTION_MS); tick = fn; return timer; }) as unknown as typeof setInterval);
  const cleared = t.mock.method(globalThis, "clearInterval", (() => {}) as typeof clearInterval);
  try {
    startImportPreviewCleanup(host); startImportPreviewCleanup(host); tick();
    assert.equal(selections, 1); assert.equal(scheduled.mock.callCount(), 1);
    let stopped = false;
    const stopping = stopImportPreviewCleanup(host).then(() => { stopped = true; });
    await Promise.resolve(); assert.equal(stopped, false); tick(); assert.equal(selections, 1);
    release(); await stopping; await stopImportPreviewCleanup(host);
    assert.equal(cleared.mock.callCount(), 1);
    startImportPreviewCleanup(host); await new Promise(resolve => setImmediate(resolve));
    assert.equal(selections, 2); assert.equal(scheduled.mock.callCount(), 2);
    process.env.IDAMBOX_APP_LMS_ENABLED = "false"; tick(); assert.equal(selections, 2);
    await stopImportPreviewCleanup(host);
  } finally { release(); await stopImportPreviewCleanup(host); if (prior === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = prior; }
});

test("cleanup errors never log driver text or source data", async t => {
  const prior = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "true";
  const messages: string[] = [];
  const host = { db: { inTransaction: () => false, metadata: { get: () => { throw new Error("private@example.test"); } } }, log: { warn: (message: string) => messages.push(message) } } as unknown as Core.Strapi;
  t.mock.method(globalThis, "setInterval", (() => ({ unref() {} })) as unknown as typeof setInterval);
  t.mock.method(globalThis, "clearInterval", (() => {}) as typeof clearInterval);
  try {
    startImportPreviewCleanup(host); await stopImportPreviewCleanup(host);
    assert.equal(messages.length, 1); assert.equal(messages[0].includes("private@example.test"), false);
  } finally { if (prior === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = prior; }
});
