import type { Core } from "@strapi/strapi";
import { IMPORT_PREVIEW } from "../bootstrap/request-bodies";
import { ownFormLimits, refuseBody, routePath } from "../platform/http-body/request-body";

// formidable 2 error codes: field size (1006) and file size (1009) are size limits; extra or duplicate parts and the rest are malformed input.
const SIZE_CODES = new Set([1006, 1009]);
const parserCode = (error: unknown): number | null => {
  const code = error instanceof Error ? (error as Error & { code?: unknown }).code : undefined;
  return typeof code === "number" && code >= 1000 && code < 1100 ? code : null;
};

/** Holds the LMS import preview to its own limits, for refused callers and chunked bodies as well. */
export default function importBody(_config: unknown, { strapi }: { strapi: Core.Strapi }) {
  return ownFormLimits(strapi, {
    parser: IMPORT_PREVIEW.parser,
    applies: (ctx) => ctx.method === "POST" && routePath(ctx.path) === IMPORT_PREVIEW.path,
    // Strapi maps only maxFileSize; every other parser limit (duplicate parts, field count/size, total size, malformed
    // multipart) would surface as 500. Refuse it before any route, admission or write, with no parser detail.
    refuseError(ctx, error) {
      const code = parserCode(error);
      if (code === null) return false;
      ctx.set("Cache-Control", "no-store");
      if (SIZE_CODES.has(code)) refuseBody(ctx, 413);
      else refuseBody(ctx, 400, "The import request is not valid multipart form data.");
      return true;
    },
  });
}
