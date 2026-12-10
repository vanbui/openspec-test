import type { Core } from "@strapi/strapi";
import { requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { refuse } from "../../enrolment/lifecycle";
import { LMS_IMPORT_PREVIEW_UID } from "../../model/people";
import { LMS_SCHEMAS, validateLmsValue } from "../../http/schemas";
import type { ImportRow } from "./templates";
import type { LmsRow } from "../../model/rules";

export const READ_PREVIEW = "GET:/api/v1/lms/admin/imports/{previewId}";
export async function ownedPreview(host: Core.Strapi, actor: AdminActor, id: string): Promise<LmsRow> {
  await requireAdminActor(host, actor);
  if (!/^[a-z0-9]{24}$/.test(id)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  // Owner predicate precedes any projection or count. Do not distinguish missing, foreign or unavailable rows.
  const row = await host.db.query(LMS_IMPORT_PREVIEW_UID).findOne({ where: { documentId: id, actor: { documentId: actor.documentId } } }) as LmsRow | null;
  if (!row || !["READY", "INVALID"].includes(String(row.status)) || !Number.isFinite(Date.parse(String(row.expiresAt)))
    || Date.parse(String(row.expiresAt)) <= Date.now()) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  return row;
}
/** Invalid cells stay private; only schema-valid typed values can cross the closed response contract. */
function responseRow(row: ImportRow): ImportRow {
  const properties = LMS_SCHEMAS.LmsAdminImportPreview.properties.rows.items.properties.values.properties;
  const values = Object.fromEntries(Object.entries(row.values).filter(([key, value]) => {
    const schema = properties[key as keyof typeof properties];
    if (!schema || row.errors.some(error => error.column === key)) return false;
    try { validateLmsValue(schema, value); return true; } catch { return false; }
  }));
  return { rowNumber: row.rowNumber, key: row.key.slice(0, 64), action: row.action, values, errors: row.errors };
}
export function previewProjection(row: LmsRow, page = 1, pageSize = 100, paginated = false) {
  const rows = row.normalizedRows as ImportRow[];
  const errors = rows.filter(value => value.action === "ERROR").length;
  return { documentId: row.documentId, kind: row.kind, digest: row.digest, status: row.status,
    expiresAt: new Date(String(row.expiresAt)).toISOString(), updatedAt: new Date(String(row.updatedAt)).toISOString(),
    counts: { rows: rows.length, creates: rows.length - errors, errors },
    rows: rows.slice((page - 1) * pageSize, page * pageSize).map(responseRow),
    ...(paginated ? { pagination: { page, pageSize, total: rows.length, hasMore: page * pageSize < rows.length } } : {}) };
}
export async function getImportPreview(host: Core.Strapi, actor: AdminActor, id: string, page: number, pageSize: number) {
  if (actor.operation !== READ_PREVIEW) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  if (!Number.isInteger(page) || page < 1 || page > 100000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
    return refuse(400, "LMS_FIELD_INVALID", "Invalid pagination.");
  return { data: previewProjection(await ownedPreview(host, actor, id), page, pageSize, true) };
}
