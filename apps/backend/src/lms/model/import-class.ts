import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import type { AdminActor } from "../audit/admin-context";
import { canonicalRequest, requireAdminRequestMutation } from "../audit/replay";
import { lockRecord, refuse } from "../enrolment/lifecycle";
import { validateImport } from "../admin/imports/validate";
import type { ImportRow } from "../admin/imports/templates";
import { LMS_CLASS_UID } from "./class";
import { validateOperationalTutors } from "./tutor-authority";
import { LMS_IMPORT_PREVIEW_UID } from "./people";
import { isWithinTransaction } from "../../platform/database-transaction";

const OPERATION = "POST:/api/v1/lms/admin/imports/{previewId}/commit";
const USER = "api::idambox-user.idambox-user";
const REFERENCES = [
  ["campusId", "campus", "api::lms-campus.lms-campus"],
  ["academicPeriodId", "academicPeriod", "api::lms-academic-period.lms-academic-period"],
  ["subjectLevelId", "subjectLevel", "api::lms-subject-level.lms-subject-level"],
] as const;
const stale = (): never => refuse(409, "IMPORT_PREVIEW_STALE", "The import changed or is unavailable. Upload a fresh preview.");
type Capability = { host: Core.Strapi; actor: AdminActor; previewId: string; trx: Knex.Transaction;
  data: Record<string, unknown>; expected: string; active: boolean; created: boolean; related: boolean; id?: number };
const writes = new AsyncLocalStorage<Capability>();

/** People precede references; all parents precede deciding reads and creations. Shared with the commit validator. */
export async function lockImportClassParents(host: Core.Strapi, rows: ImportRow[]): Promise<void> {
  const people = [...new Set(rows.flatMap(row => Array.isArray(row.values.tutorIds) ? row.values.tutorIds as string[] : []))].sort();
  for (const id of people) if (!await lockRecord(host, USER, id)) return stale();
  for (const [key, , uid] of REFERENCES) {
    for (const id of [...new Set(rows.map(row => String(row.values[key])))].sort())
      if (!await lockRecord(host, uid, id)) return stale();
  }
}

/** The Tutor guard consumes exactly one create and its matching relation persistence, never an update or inverse. */
export async function consumeImportClassWrite(host: Core.Strapi, uid: string, id: unknown, data: unknown, stage?: "create" | "attach"): Promise<boolean> {
  const cap = writes.getStore();
  if (!stage || !cap?.active || cap.host !== host || uid !== LMS_CLASS_UID || cap.data !== data || JSON.stringify(data) !== cap.expected || cap.actor.operation !== OPERATION
    || !await isWithinTransaction(host, cap.trx)) return false;
  await requireAdminRequestMutation(host, cap.actor, { type: "import-preview", documentId: cap.previewId });
  if (stage === "create") {
    if (id !== undefined) return false;
    if (cap.created) return false;
    cap.created = true;
  } else {
    if (!cap.created || cap.related || typeof id !== "number") return false;
    const row = await host.db.query(LMS_CLASS_UID).findOne({ where: { id }, select: ["documentId"] });
    if (row?.documentId !== cap.data.documentId) return false;
    cap.id = id; cap.related = true;
  }
  return true;
}

/** Import-only creation, bound to the owned persisted preview and its entire normalized create set.
 * Query persistence keeps the capability exact-data, including its numeric relation ids. The same
 * ClassInput, field/date, reference, duplicate and resulting Tutor validators run before any create.
 * The caller owns the per-target audit append; this seam emits no class events of its own.
 */
export async function createImportedClasses(host: Core.Strapi, actor: AdminActor, previewId: string,
  rows: ImportRow[], onCreated: (id: string) => Promise<void>): Promise<string[]> {
  await requireAdminRequestMutation(host, actor, { type: "import-preview", documentId: previewId });
  if (actor.operation !== OPERATION) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  if (!await lockRecord(host, LMS_IMPORT_PREVIEW_UID, previewId)) return stale();
  const preview = await host.db.query(LMS_IMPORT_PREVIEW_UID).findOne({ where: { documentId: previewId,
    actor: { documentId: actor.documentId }, kind: "CLASSES", status: "READY" } });
  if (!preview || !Number.isFinite(Date.parse(String(preview.expiresAt))) || Date.parse(String(preview.expiresAt)) <= Date.now()
    || canonicalRequest(preview.normalizedRows) !== canonicalRequest(rows)) return stale();
  await lockImportClassParents(host, rows);
  const checked = await validateImport(host, actor, { kind: "CLASSES", rows });
  if (checked.rows.some(row => row.errors.some(error => error.code === "SELF_ADMINISTRATION_REFUSED")))
    return refuse(409, "SELF_ADMINISTRATION_REFUSED", "An administrator cannot administer their own person.");
  if (checked.rows.some(row => row.action !== "CREATE" || row.errors.length)) return stale();
  const result: string[] = [];
  for (const row of checked.rows) {
    // Reuse the full resulting-set validator as well as preview's per-candidate diagnostics.
    await validateOperationalTutors(host, actor, [], row.values.tutorIds as string[] ?? []);
    const data: Record<string, unknown> = { documentId: randomBytes(12).toString("hex"), createdAt: new Date(), updatedAt: new Date() };
    for (const key of ["className", "description", "classDayTime", "zoomLink"])
      if (row.values[key] !== undefined) data[key] = row.values[key];
    for (const key of ["startDate", "endDate"])
      if (row.values[key] !== undefined) data[key] = new Date(String(row.values[key]));
    for (const [key, field, uid] of REFERENCES) {
      const parent = await host.db.query(uid).findOne({ where: { documentId: row.values[key] }, select: ["id"] });
      if (!parent) return stale();
      data[field] = parent.id;
    }
    data.tutors = [];
    for (const id of row.values.tutorIds as string[] ?? []) {
      const person = await host.db.query(USER).findOne({ where: { documentId: id }, select: ["id"] });
      if (!person) return stale();
      (data.tutors as number[]).push(person.id);
    }
    const cap: Capability = { host, actor, previewId, trx: (await host.db.transaction()).get(), data, expected: JSON.stringify(data),
      active: true, created: false, related: false };
    let created;
    try {
      created = await writes.run(cap, () => host.db.query(LMS_CLASS_UID).create({ data }));
      if (!cap.created || !cap.related || created.id !== cap.id) throw new Error("LMS_IMPORT_CLASS_WRITE_UNGUARDED");
    } finally { cap.active = false; }
    result.push(created.documentId);
    await onCreated(created.documentId);
  }
  return result;
}
