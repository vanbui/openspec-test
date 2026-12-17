import type { Core } from "@strapi/strapi";
import { unlink } from "node:fs/promises";
import { MEDIA_LIBRARY_UPLOAD, VIDEO_UPLOAD } from "../bootstrap/request-bodies";
import { isAdminSession } from "../platform/admin-session";
import { isApplicationEnabled } from "../platform/application-config";
import { ownFormLimits, refuseBody, routePath } from "../platform/http-body/request-body";
import { SHARED_BODY } from "../platform/http-body/shared-body";

type ParsedFile = { size?: unknown; mimetype?: unknown; type?: unknown; filepath?: unknown };
const SHARED_FILE_BYTES = SHARED_BODY.formidable.maxFileSize;

function parsedFiles(files: unknown): ParsedFile[] {
  if (!files || typeof files !== "object") return [];
  return Object.values(files as Record<string, ParsedFile | ParsedFile[] | undefined>)
    .flatMap((entry) => Array.isArray(entry) ? entry : [entry]).filter((file): file is ParsedFile => !!file && typeof file === "object");
}

/**
 * Quick task 261119-cxl (D-02): an admin may upload one video of up to 500 MiB to the Media Library, to attach it to an
 * LMS Class Recording or Homework Video for the Vimeo upload job.
 *
 * Only a request with LMS on, an active admin session (F1) and a declared length above the shared file limit is parsed
 * here, and any file above that limit must be a video. Every other request, including one with no declared length, keeps
 * strapi::body. Admin authentication still runs on the route; the parsers and csrm-multipart-cleanup remove the files.
 */
export default function videoUploadBody(_config: unknown, { strapi }: { strapi: Core.Strapi }) {
  return ownFormLimits(strapi, {
    parser: VIDEO_UPLOAD.parser,
    bytes: VIDEO_UPLOAD.bytes,
    async applies(ctx) {
      const declared = ctx.get("content-length");
      return isApplicationEnabled("lms") && ctx.method === "POST" && MEDIA_LIBRARY_UPLOAD.test(routePath(ctx.path))
        && /^[0-9]{1,16}$/.test(declared) && Number(declared) > SHARED_FILE_BYTES && isAdminSession(strapi, ctx.get("authorization"));
    },
    async refuseForm(ctx) {
      const files = parsedFiles(ctx.request.files);
      if (!files.some((file) => typeof file.size === "number" && file.size > SHARED_FILE_BYTES
        && !String(file.mimetype ?? file.type ?? "").toLowerCase().startsWith("video/"))) return false;
      await Promise.all(files.map((file) => typeof file.filepath === "string" ? unlink(file.filepath).catch(() => undefined) : undefined));
      delete ctx.request.files;
      refuseBody(ctx, 413);
      return true;
    },
  });
}
