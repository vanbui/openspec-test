import type { Core } from "@strapi/strapi";
import { loadEffectiveGrants, type GrantReader } from "../../../platform/effective-grants";
import { requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { runAdminRequest } from "../../audit/replay";
import { appendAdminEvent, LMS_EVENT_LOG_UID } from "../../audit/event-log";
import { lockRecord, refuse } from "../../enrolment/lifecycle";
import { createPendingEnrolment, type PendingEnrolmentInput } from "../../enrolment/pending";
import { createFamilyEnrolment } from "../../enrolment/family";
import { validateLmsInput } from "../../http/schemas";
import { createImportedClasses, lockImportClassParents } from "../../model/import-class";
import { commitPrivatePreview } from "../../model/import-preview";
import { LMS_IMPORT_PREVIEW_UID } from "../../model/people";
import type { LmsRow } from "../../model/rules";
import { familyInput, validateImport } from "./validate";
import type { ImportRow, ParsedImport } from "./templates";

export const COMMIT_IMPORT = "POST:/api/v1/lms/admin/imports/{previewId}/commit";
export type CommitInput = { requestId: string; expectedUpdatedAt: string; digest: string };
const stale = (): never => refuse(409, "IMPORT_PREVIEW_STALE", "The import changed or is unavailable. Upload a fresh preview.");

/** No grant cache: a previously admitted actor must still hold this exact explicit Role-bound operation. */
async function currentAdmission(host: Core.Strapi, actor: AdminActor) {
  await requireAdminActor(host, actor);
  const grants = await loadEffectiveGrants(host as unknown as GrantReader, actor, "lms");
  if (!grants || grants.registeredSourceService || !grants.explicitRoles.some(role => role.birthright === false && role.name === "LMS Administrator"
    && role.functions?.some(fn => fn.functionApis?.some(api => api.url === COMMIT_IMPORT))))
    return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
}

/** One actor-serialized request, one locked preview, one transaction for all creations and audit events. */
export async function commitImport(host: Core.Strapi, actor: AdminActor, previewId: string, input: CommitInput) {
  if (actor.operation !== COMMIT_IMPORT) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput("lms/admin-commit-import", { params: { previewId }, body: { data: input } });
  let preview: LmsRow;
  let parsed: ParsedImport;
  const result = await runAdminRequest(host, actor, { requestId: input.requestId, body: input,
    target: { type: "import-preview", documentId: previewId } }, {
    admit: async prior => {
      await currentAdmission(host, actor);
      // A recorded identical request needs no preview rows, status or TTL. The request runner checks its digest.
      if (prior) return;
      if (!await lockRecord(host, LMS_IMPORT_PREVIEW_UID, previewId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const owned = await host.db.query(LMS_IMPORT_PREVIEW_UID).findOne({ where: { documentId: previewId, actor: { documentId: actor.documentId } } });
      if (!owned) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      preview = owned as LmsRow;
    },
    checkVersion: async () => {
      if (preview.status !== "READY" || preview.digest !== input.digest || !Number.isFinite(Date.parse(String(preview.expiresAt)))
        || Date.parse(String(preview.expiresAt)) <= Date.now()
        || Date.parse(String(preview.updatedAt)) !== Date.parse(input.expectedUpdatedAt)) return stale();
      if (!["STUDENTS", "FAMILIES", "CLASSES"].includes(String(preview.kind))) return refuse(409, "IMPORT_PREVIEW_STALE", "This import kind is not available for commit.");
      const rows = preview.normalizedRows as ImportRow[];
      if (!Array.isArray(rows) || !rows.length || rows.length > 500 || rows.some(row => row.action !== "CREATE" || row.errors.length)) return stale();
      // Campus is the existing public single/family submission duplicate serialization boundary.
      // Lock every parent in sorted order before validating even the first row. No domain writes precede validation.
      if (preview.kind === "CLASSES") await lockImportClassParents(host, rows);
      const campuses = preview.kind === "CLASSES" ? [] : [...new Set(rows.map(row => String(row.values.campusId)))].sort();
      for (const id of campuses) if (!await lockRecord(host, "api::lms-campus.lms-campus", id)) return stale();
      const subjects = [...new Set(rows.flatMap(row => row.values.subjectIds as string[] ?? []))].sort();
      for (const id of subjects) if (!await lockRecord(host, "api::lms-subject.lms-subject", id)) return stale();
      parsed = await validateImport(host, actor, { kind: preview.kind, rows } as ParsedImport);
      if (parsed.rows.some(row => row.errors.some(error => error.code === "SELF_ADMINISTRATION_REFUSED")))
        return refuse(409, "SELF_ADMINISTRATION_REFUSED", "An administrator cannot administer their own person.");
      if (parsed.rows.some(row => row.action !== "CREATE" || row.errors.length)) return stale();
    },
    mutate: async () => {
      const createdIds: string[] = [];
      // Per-created-record evidence uses the approved import event on each created target. It is not a record-opened
      // event, so access-event retention never purges it. The preview-level IMPORT_COMMITTED event is appended last.
      const audit = async (id: string, target: "class" | "enrolment" = "enrolment") => {
        await appendAdminEvent(host, actor, { eventType: "IMPORT_COMMITTED", targetType: target,
          targetDocumentId: id, userDocumentId: null, requestId: input.requestId,
          dedupeKey: `import:${previewId}:${id}`, payload: { resource: target, operation: previewId } });
      };
      if (parsed.kind === "STUDENTS") {
        for (const row of parsed.rows) {
          const v = row.values;
          const data: PendingEnrolmentInput = { firstName: String(v.firstName), lastName: String(v.lastName), contactEmail: String(v.email), campus: String(v.campusId) };
          for (const key of ["contactPhone", "guardianName", "guardianEmail", "guardianPhone", "dateOfBirth", "yearLevel", "daySchool"] as const)
            if (v[key] !== undefined) data[key] = v[key] as string;
          if (v.subjectIds !== undefined) data.subjects = v.subjectIds as string[];
          const id = await createPendingEnrolment(host, data);
          if (!id) return stale(); // Public submission may silently acknowledge duplicates; imports never skip.
          createdIds.push(id);
          await audit(id);
        }
      } else if (parsed.kind === "CLASSES") {
        createdIds.push(...await createImportedClasses(host, actor, previewId, parsed.rows, id => audit(id, "class")));
      } else {
        const groups = new Map<string, ImportRow[]>();
        for (const row of parsed.rows) { const key = String(row.values.familyKey); groups.set(key, [...groups.get(key) ?? [], row]); }
        for (const rows of groups.values()) {
          const family = await createFamilyEnrolment(host, familyInput(rows));
          if (!family.familyId || family.documentIds.length !== rows.length) return stale();
          // The family group is linked from every child enrolment, whose events carry the evidence.
          createdIds.push(family.familyId, ...family.documentIds);
          for (const id of family.documentIds) await audit(id);
        }
      }
      const outcome = { previewId, kind: parsed.kind, createdIds, createdCount: createdIds.length };
      // The private summary retains only ids/count/kind and the event lookup recipe; source rows remain private.
      await commitPrivatePreview(host, actor, preview.id, { ...outcome, requestId: input.requestId });
      return { outcome, event: { eventType: "IMPORT_COMMITTED", targetType: "import-preview", targetDocumentId: previewId,
        userDocumentId: null, payload: { rowCount: parsed.rows.length, createdCount: createdIds.length, previewDigest: input.digest } } };
    },
  });
  const event = await host.db.query(LMS_EVENT_LOG_UID).findOne({ where: { eventType: "IMPORT_COMMITTED", targetDocumentId: previewId,
    correlationId: input.requestId, actor: { documentId: actor.documentId } }, select: ["documentId"] });
  if (!event) throw new Error("LMS_IMPORT_COMMIT_EVENT_MISSING");
  return { data: { previewId, kind: result.outcome.kind, created: result.outcome.createdCount,
    documentIds: result.outcome.createdIds, eventId: event.documentId } };
}
