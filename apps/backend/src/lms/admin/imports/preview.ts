import { createHash, randomBytes } from "node:crypto";
import type { Core } from "@strapi/strapi";
import { requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { canonicalRequest, runAdminRequest } from "../../audit/replay";
import { validateLmsInput } from "../../http/schemas";
import { refuse } from "../../enrolment/lifecycle";
import { createPrivatePreview } from "../../model/import-preview";
import { parseImport } from "./parse";
import { validateImport } from "./validate";
import { ownedPreview, previewProjection } from "./reads";
import type { ImportKind } from "./templates";

export const PREVIEW_IMPORT = "POST:/api/v1/lms/admin/imports/preview";
export type PreviewInput = { requestId: string; kind: ImportKind };
export async function previewImport(host: Core.Strapi, actor: AdminActor, input: PreviewInput, bytes: Uint8Array) {
  if (actor.operation !== PREVIEW_IMPORT) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput("lms/admin-preview-import", { body: { data: input } });
  const parsed = parseImport(input.kind, bytes);
  // Bind normalized content and kind, never time-dependent eligibility diagnostics, to request identity.
  const digest = createHash("sha256").update(canonicalRequest(parsed)).digest("hex");
  const result = await runAdminRequest(host, actor, { requestId: input.requestId, body: { kind: input.kind, digest }, target: { type: "import-preview", documentId: null } }, {
    admit: async prior => { if (prior) await ownedPreview(host, actor, String(prior.previewId)); },
    checkVersion: async () => {},
    mutate: async () => {
      const validated = await validateImport(host, actor, parsed);
      const errors = validated.rows.filter(row => row.action === "ERROR").length;
      const row = await createPrivatePreview(host, actor, { documentId: randomBytes(12).toString("hex"), createdAt: new Date(), updatedAt: new Date(), actor: (await requireAdminActor(host, actor)).id, kind: input.kind, digest,
        status: errors ? "INVALID" : "READY", expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        normalizedRows: validated.rows, diagnostics: validated.rows.map(({ rowNumber, errors }) => ({ rowNumber, errors })) });
      return { outcome: { previewId: row.documentId }, event: { eventType: "IMPORT_PREVIEWED", targetType: "import-preview", targetDocumentId: row.documentId,
        userDocumentId: null, payload: { rowCount: validated.rows.length, previewDigest: digest } } };
    },
  });
  return { data: previewProjection(await ownedPreview(host, actor, String(result.outcome.previewId))) };
}
