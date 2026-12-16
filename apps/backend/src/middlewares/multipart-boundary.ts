import type { Core } from "@strapi/strapi";
import { CSV_MAX_BYTES } from "../api/csrm-administration/services/csv-import";
import { ATTACHMENT_LIMITS } from "../csrm/files/attachment-policy";
import { IMPORT_MAX_BYTES as RISK_IMPORT_MAX_BYTES } from "../csrm/spreadsheets/import-file";
import { IMPORT_MAX_BYTES as LMS_IMPORT_MAX_BYTES } from "../lms/admin/imports/templates";
import { MAX_DOCX_BYTES } from "../lms/docx/types";
import { VIDEO_UPLOAD_MAX_BYTES } from "../lms/media/vimeo-upload";
import { MAX_OMR_PDF_BYTES } from "../lms/omr/pdf";
import { isAdminSession } from "../platform/admin-session";

type Handler = Exclude<ReturnType<ReturnType<Core.Strapi["middleware"]>>, void>;
type Context = Parameters<Handler>[0];
type Upload = { path: RegExp; fileBytes: number };

/** Room for the multipart framing and the form fields sent beside a file. */
const FRAMING_BYTES = 1_048_576;
const ID = "[^/]+";

/** The admin Media Library's upload routes: one file, several files, and a replacement (`@strapi/upload` routes/admin.js). */
export const MEDIA_LIBRARY_UPLOAD = new RegExp(`^/upload(/files(/${ID}/replace)?)?$`);

/** The router matches paths case-insensitively and with a trailing slash, so a path is compared in this form. */
export const routePath = (path: string): string => path.toLowerCase().replace(/\/+$/, "");

/**
 * Every route that reads an uploaded file, with the largest file it documents. A route that starts to take one is added
 * here: multipart-boundary.unit.test.ts compares this list with the code that reads `request.files`.
 */
export const UPLOAD_ROUTES: readonly Upload[] = [
  { path: new RegExp("^/api/v1/(risk_types|controls|information_systems|information_assets)/import(/preview|/error_report)?$"), fileBytes: CSV_MAX_BYTES },
  { path: new RegExp(`^/api/v1/risk_assessments/${ID}/risk_imports/${ID}/(preview|commit|error_report)$`), fileBytes: RISK_IMPORT_MAX_BYTES },
  { path: new RegExp(`^/api/v1/assessment_requests/${ID}/attachments$`), fileBytes: ATTACHMENT_LIMITS.maxBytes },
  { path: new RegExp(`^/api/v1/risks/${ID}/evidence$`), fileBytes: ATTACHMENT_LIMITS.maxBytes },
  { path: /^\/api\/v1\/lms\/admin\/imports\/preview$/, fileBytes: LMS_IMPORT_MAX_BYTES },
  { path: /^\/lms\/online-tests\/import$/, fileBytes: MAX_DOCX_BYTES },
  { path: /^\/lms\/offline-exams\/recognize$/, fileBytes: MAX_OMR_PDF_BYTES },
  // global::lms-video-upload-body and strapi::body keep their lower limits behind this one.
  { path: MEDIA_LIBRARY_UPLOAD, fileBytes: VIDEO_UPLOAD_MAX_BYTES },
];

const REFUSALS = {
  401: ["UnauthorizedError", "Missing or invalid credentials"],
  413: ["PayloadTooLargeError", "The request body exceeds the permitted size."],
  415: ["UnsupportedMediaTypeError", "The request media type is unsupported."],
} as const;

/** The status that refuses this multipart request, or the most bytes its body may have. */
export function multipartLimit(request: { method: string; path: string; length: string }): { refused: 413 | 415 } | { bytes: number } {
  const path = routePath(request.path);
  const upload = request.method === "POST" ? UPLOAD_ROUTES.find((route) => route.path.test(path)) : undefined;
  if (!upload) return { refused: 415 };
  const bytes = upload.fileBytes + FRAMING_BYTES;
  return Number(request.length) > bytes ? { refused: 413 } : { bytes };
}

/**
 * Ends a body at the limit while a parser reads it. The web applications send no length: Next.js forwards a form as a
 * stream. The parser sees an error in the words that strapi::body answers with 413, and the rest is dropped.
 */
function boundBody(request: Context["req"], bytes: number): void {
  const emit = request.emit.bind(request) as (event: string | symbol, ...args: unknown[]) => boolean;
  let received = 0;
  request.emit = ((event: string | symbol, ...args: unknown[]) => {
    if (event !== "data") return emit(event, ...args);
    const before = received;
    received += (args[0] as Buffer).length;
    if (received <= bytes) return emit(event, ...args);
    if (before > bytes) return true;
    emit("error", new Error(`maxFileSize exceeded: the body has more than ${bytes} bytes`));
    request.resume();
    return true;
  }) as typeof request.emit;
}

/**
 * Refuses a multipart body before any parser writes it to disk (platform 03-CONTEXT D-11). strapi::body runs ahead of
 * authentication and has one limit for every path, so without this a stranger could post 250 MB to any URL. The Media Library
 * takes the largest files, so its uploads also need an administrator's session here.
 */
export default function multipartBoundary(_config: unknown, { strapi }: { strapi: Core.Strapi }) {
  return async (ctx: Context, next: () => Promise<unknown>): Promise<void> => {
    if (!ctx.get("content-type").trim().toLowerCase().startsWith("multipart/")) { await next(); return; }
    const limit = multipartLimit({ method: ctx.method, path: ctx.path, length: ctx.get("content-length") });
    let status: keyof typeof REFUSALS | null = "refused" in limit ? limit.refused : null;
    if (status === null && MEDIA_LIBRARY_UPLOAD.test(routePath(ctx.path)) && !(await isAdminSession(strapi, ctx.get("authorization")))) status = 401;
    if (status === null) {
      if ("bytes" in limit) boundBody(ctx.req, limit.bytes);
      await next();
      return;
    }
    const [name, message] = REFUSALS[status];
    ctx.status = status;
    ctx.body = { data: null, error: { status, name, message, details: {} } };
    // Discard what is still arriving without keeping it.
    ctx.req.resume();
  };
}
