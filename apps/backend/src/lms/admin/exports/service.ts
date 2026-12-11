import type { Core } from "@strapi/strapi";
import { loadEffectiveGrants, type GrantReader } from "../../../platform/effective-grants";
import { admittedAdminActor, requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { runAdminRequest } from "../../audit/replay";
import { lockRecord, refuse } from "../../enrolment/lifecycle";
import type { AcademicContext } from "../../http/academic";
import { validateLmsInput } from "../../http/schemas";
import { selectExport } from "./select";
import type { ExportKind } from "./projection";
import { exportCsv } from "./csv";
import { exportXlsx } from "./xlsx";

export type ExportInput = { requestId: string; classId: string; academicPeriodId?: string; format: "CSV" | "XLSX" };
export const exportOperation = (kind: ExportKind) => `POST:/api/v1/lms/admin/exports/${kind}`;
export const EXPORT_MIME = { CSV: "text/csv; charset=utf-8", XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } as const;
export async function generateAdminExport(host: Core.Strapi, actor: AdminActor, kind: ExportKind, input: ExportInput) {
  if (actor.operation !== exportOperation(kind)) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput(`lms/admin-export-${kind}`, { body: { data: input } });
  let bytes: Buffer | undefined;
  await runAdminRequest(host, actor, { requestId: input.requestId, body: input, target: { type: "export", documentId: input.classId } }, {
    admit: async () => {
      await requireAdminActor(host, actor);
      // Fresh database grant read inside the serialized transaction, including on identical retries.
      const grants = await loadEffectiveGrants(host as unknown as GrantReader, actor, "lms");
      if (!grants || grants.registeredSourceService || !grants.explicitRoles.some(role => role.name === "LMS Administrator" && role.birthright === false
        && role.functions?.some(fn => fn.functionApis?.some(api => api.url === actor.operation))))
        return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
      if (!await lockRecord(host, "api::lms-class.lms-class", input.classId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    },
    replay: async () => {
      const selected = await selectExport(host, kind, input);
      bytes = input.format === "CSV" ? exportCsv(kind, selected.rows) : await exportXlsx(kind, selected.rows);
    },
    checkVersion: async () => {},
    mutate: async () => {
      const selected = await selectExport(host, kind, input);
      bytes = input.format === "CSV" ? exportCsv(kind, selected.rows) : await exportXlsx(kind, selected.rows);
      return { outcome: { classId: input.classId, kind, format: input.format.toLowerCase(), rowCount: selected.rows.length },
        event: { eventType: "DATA_EXPORTED", targetType: "export", targetDocumentId: input.classId, userDocumentId: null,
          payload: { format: input.format.toLowerCase(), rowCount: selected.rows.length } } };
    },
  });
  if (!bytes) throw new Error("EXPORT_BYTES_REQUIRED");
  return { bytes, mime: EXPORT_MIME[input.format], filename: `lms-${kind}-${input.requestId.toLowerCase()}.${input.format.toLowerCase()}` };
}

type BinaryContext = AcademicContext & { set: (name: string, value: string) => void; body?: Buffer };
export async function serveAdminExport(host: Core.Strapi, ctx: BinaryContext, kind: ExportKind) {
  const actor = admittedAdminActor(host, ctx.state, exportOperation(kind));
  const valid = validateLmsInput(`lms/admin-export-${kind}`, { query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
  const file = await generateAdminExport(host, actor, kind, (valid.body as { data: ExportInput }).data);
  // generateAdminExport resolves only after the audit transaction commits. No success headers/body precede it.
  ctx.set("Content-Type", file.mime);
  ctx.set("Content-Disposition", `attachment; filename="${file.filename}"`);
  ctx.set("Cache-Control", "private, no-store");
  ctx.set("Content-Length", String(file.bytes.length));
  ctx.status = 200;
  ctx.body = file.bytes;
}
