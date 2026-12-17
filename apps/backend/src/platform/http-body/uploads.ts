import type { Core } from "@strapi/strapi";
import { isAdminSession } from "../admin-session";
import { FRAMING_BYTES, refuseBody, routePath, type BodyContext, type BodyMiddleware } from "./request-body";

/** A route that reads an uploaded file, with the largest file it documents. */
export type Upload = { path: RegExp; fileBytes: number; /** Only with an administrator's session. */ administrators?: true };

/** The status that refuses this multipart request, or the most bytes its body may have. */
export function multipartLimit(uploads: readonly Upload[], request: { method: string; path: string; length: string }): { refused: 413 | 415 } | { bytes: number; upload: Upload } {
  const path = routePath(request.path);
  const upload = request.method === "POST" ? uploads.find((route) => route.path.test(path)) : undefined;
  if (!upload) return { refused: 415 };
  const bytes = upload.fileBytes + FRAMING_BYTES;
  return Number(request.length) > bytes ? { refused: 413 } : { bytes, upload };
}

/**
 * Ends a body at the limit while a parser reads it. The web applications send no length: Next.js forwards a form as a
 * stream. The parser sees an error in the words that strapi::body answers with 413, and the rest is dropped.
 */
function boundBody(request: BodyContext["req"], bytes: number): void {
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
 * Refuses a multipart body before any parser writes it to disk (platform 03-CONTEXT D-11), unless its route takes files
 * and it fits. Without this a stranger could post 250 MB to any URL.
 */
export function uploadBoundary(strapi: Core.Strapi, uploads: readonly Upload[]): BodyMiddleware {
  return async (ctx: BodyContext, next: () => Promise<unknown>): Promise<void> => {
    if (!ctx.get("content-type").trim().toLowerCase().startsWith("multipart/")) { await next(); return; }
    const limit = multipartLimit(uploads, { method: ctx.method, path: ctx.path, length: ctx.get("content-length") });
    if ("refused" in limit) { refuseBody(ctx, limit.refused); return; }
    if (limit.upload.administrators && !(await isAdminSession(strapi, ctx.get("authorization")))) { refuseBody(ctx, 401); return; }
    boundBody(ctx.req, limit.bytes);
    await next();
  };
}
