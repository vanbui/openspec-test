import { open } from "node:fs/promises";
import { admittedAdminActor } from "../../../lms/audit/admin-context";
import { validateLmsInput } from "../../../lms/http/schemas";
import type { AcademicContext } from "../../../lms/http/academic";
import { refuse } from "../../../lms/enrolment/lifecycle";
import { IMPORT_MAX_BYTES } from "../../../lms/admin/imports/templates";
import { ImportFileError } from "../../../lms/admin/imports/parse";
import { previewImport, PREVIEW_IMPORT, type PreviewInput } from "../../../lms/admin/imports/preview";
import { getImportPreview, READ_PREVIEW } from "../../../lms/admin/imports/reads";
import { commitImport, COMMIT_IMPORT, type CommitInput } from "../../../lms/admin/imports/commit";
type Context = AcademicContext & { is: (mime: string) => unknown; request: { body?: unknown; files?: Record<string, unknown> } };
export default {
  commitImport: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, COMMIT_IMPORT);
    const valid = validateLmsInput("lms/admin-commit-import", { params: { previewId: ctx.params?.previewId },
      query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
    return commitImport(strapi, actor, String(ctx.params?.previewId), (valid.body as { data: CommitInput }).data);
  },
  previewImport: async (ctx: Context) => {
    const actor = admittedAdminActor(strapi, ctx.state, PREVIEW_IMPORT);
    const body = ctx.request.body as Record<string, unknown> | undefined;
    const files = ctx.request.files;
    if (!ctx.is("multipart") || !body || Object.keys(body).length !== 1 || !Object.prototype.hasOwnProperty.call(body, "data")
      || !files || Object.keys(files).length !== 1 || !files.file || Array.isArray(files.file))
      return refuse(400, "LMS_FIELD_INVALID", "Supply one CSV file and data.");
    let data: unknown;
    try { data = typeof body.data === "string" ? JSON.parse(body.data) : body.data; }
    catch { return refuse(400, "LMS_FIELD_INVALID", "Supply valid import data."); }
    const valid = validateLmsInput("lms/admin-preview-import", { query: ctx.query, querystring: ctx.querystring, body: { data } });
    const upload = files.file as { filepath?: unknown; originalFilename?: unknown };
    if (typeof upload.filepath !== "string" || typeof upload.originalFilename !== "string" || !/\.csv$/i.test(upload.originalFilename))
      return refuse(400, "LMS_FIELD_INVALID", "Supply one CSV file.");
    const handle = await open(upload.filepath, "r");
    try {
      const info = await handle.stat();
      if (!info.isFile() || !info.size || info.size > IMPORT_MAX_BYTES) return refuse(info.size > IMPORT_MAX_BYTES ? 413 : 400, "IMPORT_FILE_INVALID", "Supply a CSV of at most 2 MiB.");
      const bytes = Buffer.alloc(IMPORT_MAX_BYTES + 1);
      let size = 0;
      while (size < bytes.length) { const read = await handle.read(bytes, size, bytes.length - size, null); if (!read.bytesRead) break; size += read.bytesRead; }
      if (size > IMPORT_MAX_BYTES) return refuse(413, "IMPORT_FILE_INVALID", "Supply a CSV of at most 2 MiB.");
      try {
        const result = await previewImport(strapi, actor, (valid.body as { data: PreviewInput }).data, bytes.subarray(0, size));
        ctx.status = 201;
        return result;
      } catch (error) { if (error instanceof ImportFileError) return refuse(400, "IMPORT_FILE_INVALID", "The CSV file is invalid."); throw error; }
    } finally { await handle.close(); }
  },
  getImportPreview: async (ctx: AcademicContext) => {
    const actor = admittedAdminActor(strapi, ctx.state, READ_PREVIEW);
    const raw = ctx.request?.body;
    const valid = validateLmsInput("lms/admin-get-import-preview", { params: { previewId: ctx.params?.previewId }, query: ctx.query,
      querystring: ctx.querystring, body: raw && typeof raw === "object" && !Object.keys(raw).length ? undefined : raw });
    const q = valid.query as { page: number; pageSize: number };
    return getImportPreview(strapi, actor, String(ctx.params?.previewId), q.page, q.pageSize);
  },
};
