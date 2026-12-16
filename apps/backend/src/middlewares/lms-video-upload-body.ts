import type { Core } from "@strapi/strapi";
import type { IncomingMessage } from "node:http";
import { unlink } from "node:fs/promises";
import { Readable } from "node:stream";
import { isAdminSession } from "../platform/admin-session";
import { isApplicationEnabled } from "../platform/application-config";
import { VIDEO_UPLOAD_MAX_BYTES } from "../lms/media/vimeo-upload";
import { AUTHORING_BODY, type AuthoringBodyState } from "./lms-authoring-body";
import { MEDIA_LIBRARY_UPLOAD, routePath } from "./multipart-boundary";

type BodyParser = Exclude<ReturnType<ReturnType<Core.Strapi["middleware"]>>, void>;
type Context = Parameters<BodyParser>[0];
type ParsedFile = { size?: unknown; mimetype?: unknown; type?: unknown; filepath?: unknown };

/** The global strapi::body per-file limit (config/middlewares.ts), pinned by the CSRM ADMIN-04 and IAM tests. */
const GLOBAL_FILE_LIMIT = 52_428_800;
/** A video of up to the upload limit plus room for the multipart framing and the admin's fileInfo field. */
const DECLARED_LIMIT = VIDEO_UPLOAD_MAX_BYTES + 1_048_576;

function refuse(ctx: Context): void {
  ctx.status = 413;
  ctx.body = { data: null, error: { status: 413, name: "PayloadTooLargeError", message: "The request body exceeds the permitted size.", details: {} } };
}

function parsedFiles(files: unknown): ParsedFile[] {
  if (!files || typeof files !== "object") return [];
  return Object.values(files as Record<string, ParsedFile | ParsedFile[] | undefined>)
    .flatMap((entry) => Array.isArray(entry) ? entry : [entry]).filter((file): file is ParsedFile => !!file && typeof file === "object");
}

/**
 * Quick task 261119-cxl (D-02): an admin may upload one video of up to 500 MiB to the Media Library (MEDIA_LIBRARY_UPLOAD), to
 * attach it to an LMS Class Recording or Homework Video for the Vimeo upload job.
 *
 * Why route-scoped: strapi::body has one global formidable configuration and no per-route limit, and the CSRM ADMIN-04
 * and IAM tests pin its 52_428_800 per-file and 262_144_000 total limits. Those limits are therefore not raised. Only a
 * request with LMS on, a Media Library upload path, multipart, an Authorization header and a declared length above the global file
 * limit (and within 500 MiB plus 1 MiB) is parsed here, by a dedicated strapi::body instance; any parsed file above the
 * global limit must be a video. strapi::body then sees an empty replay, and global::lms-authoring-body-restore puts the
 * parsed body back, as for authoring saves. Every other request, including one with no declared length, is untouched.
 * The Authorization header must also be an active admin session (F1, isAdminSession) before the large body is read.
 * Admin authentication still runs on the route; temporary files are removed by the parsers and csrm-multipart-cleanup.
 */
export default function videoUploadBody(_config: unknown, { strapi }: { strapi: Core.Strapi }) {
  const parse = strapi.middleware("strapi::body")({ formLimit: "6mb",
    formidable: { maxFileSize: VIDEO_UPLOAD_MAX_BYTES, maxTotalFileSize: VIDEO_UPLOAD_MAX_BYTES } }, { strapi });
  if (typeof parse !== "function") throw new Error("LMS video upload requires the installed body parser.");
  return async (ctx: Context, next: () => Promise<unknown>): Promise<void> => {
    const declared = ctx.get("content-length");
    if (!isApplicationEnabled("lms") || ctx.method !== "POST" || !MEDIA_LIBRARY_UPLOAD.test(routePath(ctx.path))
      || ctx.get("content-type").split(";", 1)[0].trim().toLowerCase() !== "multipart/form-data" || !ctx.get("authorization")
      || !/^[0-9]{1,16}$/.test(declared) || Number(declared) <= GLOBAL_FILE_LIMIT) {
      await next();
      return;
    }
    if (Number(declared) > DECLARED_LIMIT) { refuse(ctx); ctx.req.resume(); return; }
    if (!(await isAdminSession(strapi, ctx.get("authorization")))) {
      await next();
      return;
    }
    await parse(ctx, async () => {
      const files = parsedFiles(ctx.request.files);
      if (files.some((file) => typeof file.size === "number" && file.size > GLOBAL_FILE_LIMIT
        && !String(file.mimetype ?? file.type ?? "").toLowerCase().startsWith("video/"))) {
        await Promise.all(files.map((file) => typeof file.filepath === "string" ? unlink(file.filepath).catch(() => undefined) : undefined));
        delete ctx.request.files;
        refuse(ctx);
        return;
      }
      // strapi::body sees an empty, untyped replay and parses nothing; the restore step puts the parsed body back.
      const original = ctx.req;
      const headers = { ...original.headers };
      delete headers["content-type"];
      delete headers["content-length"];
      const replay = Object.assign(Readable.from([]), {
        headers, socket: original.socket, method: original.method, url: original.url, httpVersion: original.httpVersion,
      }) as IncomingMessage;
      (ctx.state as AuthoringBodyState)[AUTHORING_BODY] = { body: ctx.request.body, req: original };
      ctx.req = replay;
      ctx.request.req = replay;
      try { await next(); }
      finally { ctx.req = original; ctx.request.req = original; delete (ctx.state as AuthoringBodyState)[AUTHORING_BODY]; }
    });
  };
}
