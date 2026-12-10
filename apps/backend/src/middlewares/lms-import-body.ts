import type { Core } from "@strapi/strapi";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { IMPORT_MAX_BYTES } from "../lms/admin/imports/templates";
import { AUTHORING_BODY, type AuthoringBodyState } from "./lms-authoring-body";

type Parser = Exclude<ReturnType<ReturnType<Core.Strapi["middleware"]>>, void>;
type Context = Parameters<Parser>[0];
// formidable 2 error codes: field size (1006) and file size (1009) are size limits; extra or duplicate parts and the rest are malformed input.
const SIZE_CODES = new Set([1006, 1009]);
const parserCode = (error: unknown): number | null => {
  const code = error instanceof Error ? (error as Error & { code?: unknown }).code : undefined;
  return typeof code === "number" && code >= 1000 && code < 1100 ? code : null;
};

/** Lower limits only for this operation, including refused/disabled callers and chunked bodies.
 * Reuse the installed multipart parser and the existing empty-request/restore handoff.
 */
export default function importBody(_config: unknown, { strapi }: { strapi: Core.Strapi }) {
  const parse = strapi.middleware("strapi::body")({ formLimit: "4kb", formidable: {
    maxFileSize: IMPORT_MAX_BYTES, maxTotalFileSize: IMPORT_MAX_BYTES, maxFiles: 1, maxFields: 1, maxFieldsSize: 4096,
  } }, { strapi });
  if (typeof parse !== "function") throw new Error("Import preview requires the installed multipart parser.");
  return async (ctx: Context, next: () => Promise<unknown>) => {
    if (ctx.method !== "POST" || ctx.path.toLowerCase().replace(/\/+$/, "") !== "/api/v1/lms/admin/imports/preview"
      || ctx.get("content-type").split(";", 1)[0].trim().toLowerCase() !== "multipart/form-data") return next();
    let reached = false;
    try { await parse(ctx, async () => {
      reached = true;
      const original = ctx.req;
      const headers = { ...original.headers };
      delete headers["content-type"]; delete headers["content-length"];
      const replay = Object.assign(Readable.from([]), { headers, socket: original.socket, method: original.method, url: original.url, httpVersion: original.httpVersion }) as IncomingMessage;
      (ctx.state as AuthoringBodyState)[AUTHORING_BODY] = { body: ctx.request.body, req: original };
      ctx.req = replay; ctx.request.req = replay;
      try { await next(); }
      finally { ctx.req = original; ctx.request.req = original; delete (ctx.state as AuthoringBodyState)[AUTHORING_BODY]; }
    }); } catch (error) {
      // Strapi maps only maxFileSize; every other parser limit (duplicate parts, field count/size, total size, malformed
      // multipart) would surface as 500. Refuse it before any route, admission or write, with no parser detail.
      const code = parserCode(error);
      if (reached || code === null) throw error;
      const status = SIZE_CODES.has(code) ? 413 : 400;
      ctx.status = status; ctx.set("Cache-Control", "no-store");
      ctx.body = { data: null, error: { status, name: status === 413 ? "PayloadTooLargeError" : "ValidationError",
        message: status === 413 ? "The request body exceeds the permitted size." : "The import request is not valid multipart form data.", details: {} } };
    }
  };
}
