import assert from "node:assert/strict";
import test from "node:test";
import { previewProjection } from "../src/lms/admin/imports/reads";
import { parseImport } from "../src/lms/admin/imports/parse";
import { LMS_SCHEMAS, validateLmsValue } from "../src/lms/http/schemas";
import { registerImportPreviewGuard, createPrivatePreview, commitPrivatePreview } from "../src/lms/model/import-preview";

test("every diagnostic is reachable; invalid cells cannot break the typed response or disclose private metadata", () => {
  const source = "studentKey,firstName,lastName,email,campusId\n" + Array.from({ length: 500 }, (_, i) =>
    `${i === 499 ? "k".repeat(65) : `s${i}`},Student ${i},Import,${i === 449 ? "bad" : `student-${i}@example.test`},${"a".repeat(24)}`).join("\n");
  const parsed = parseImport("STUDENTS", Buffer.from(source));
  const row = { id: 1, documentId: "b".repeat(24), kind: parsed.kind, digest: "a".repeat(64), status: "INVALID",
    actor: { documentId: "c".repeat(24) }, normalizedRows: parsed.rows, diagnostics: "PRIVATE_SENTINEL", commitSummary: "PRIVATE_SENTINEL",
    expiresAt: "2026-12-10T01:00:00Z", updatedAt: "2026-12-10T00:30:00Z" };
  const initial = previewProjection(row); validateLmsValue(LMS_SCHEMAS.LmsAdminImportPreview, initial);
  assert.deepEqual(initial.counts, { rows: 500, creates: 498, errors: 2 }); assert.equal(initial.rows.length, 100);
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const value = previewProjection(row, page, 100, true); validateLmsValue(LMS_SCHEMAS.LmsAdminImportPreviewPage, value);
    assert.deepEqual(value.counts, initial.counts); all.push(...value.rows);
    assert.equal(JSON.stringify(value).includes("PRIVATE_SENTINEL"), false); assert.equal("actor" in value, false);
  }
  assert.equal(all.length, 500); assert.equal(all[449].values.email, undefined); assert.ok(all[449].errors.some(error => error.code === "EMAIL"));
  assert.equal(all[499].key.length, 64); assert.equal(all[499].values.studentKey, undefined); assert.ok(all[499].errors.some(error => error.code === "KEY_LENGTH"));
  assert.equal(parsed.rows[449].values.email, "bad", "private normalized input remains available for revalidation");
});

test("raw create/update/delete/bulk and relation calls cannot issue or borrow a preview capability", async () => {
  let lifecycle: Record<string, (...args: unknown[]) => Promise<unknown>> = {};
  const manager = Object.fromEntries(["attachRelations", "updateRelations", "deleteRelations"].map(key => [key, async (..._args: unknown[]) => { throw new Error("UNGUARDED_WRITE"); }]));
  const host = { db: { lifecycles: { subscribe: (value: typeof lifecycle) => { lifecycle = value; } }, entityManager: manager } };
  registerImportPreviewGuard(host as never, error => error);
  for (const method of ["beforeCreate", "beforeUpdate", "beforeDelete", "beforeCreateMany", "beforeUpdateMany", "beforeDeleteMany"])
    await assert.rejects(async () => lifecycle[method]({ params: { data: {} } }), { code: "LMS_IMPORT_PREVIEW_WRITE_FORBIDDEN" });
  for (const method of Object.keys(manager)) await assert.rejects(manager[method]("api::lms-import-preview.lms-import-preview", 1, {}), { code: "LMS_IMPORT_PREVIEW_WRITE_FORBIDDEN" });
  await assert.rejects(createPrivatePreview(host as never, {} as never, {}), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
  await assert.rejects(commitPrivatePreview(host as never, {} as never, 1, {}), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
});
