import type { Core } from "@strapi/strapi";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";

type BodyParser = Exclude<ReturnType<ReturnType<Core.Strapi["middleware"]>>, void>;
type Context = Parameters<BodyParser>[0];
const LIMIT = 16 * 1024;
const PUBLIC_PATHS = new Set(["/api/v1/lms/enrolments", "/api/v1/lms/family_enrolments"]);

/** Bound only the public lead transport, before the shared parser sees any bytes. */
export default function publicBody() {
  return async (ctx: Context, next: () => Promise<unknown>): Promise<void> => {
    // The router matches paths case-insensitively and with a trailing slash, so the bound must too.
    // lms-phase-20-families-consent item 4: the family form shares the bound (six children fit well inside it).
    if (ctx.method !== "POST" || !PUBLIC_PATHS.has(ctx.path.toLowerCase().replace(/\/+$/, ""))) {
      await next();
      return;
    }
    const refuse = (status: 413 | 415) => {
      ctx.status = status;
      ctx.body = { data: null, error: { status, name: status === 413 ? "PayloadTooLargeError" : "UnsupportedMediaTypeError",
        message: status === 413 ? "The request body exceeds the permitted size." : "The request media type is unsupported.", details: {} } };
      // Discard unread transport bytes without retaining them or invoking downstream code.
      ctx.req.resume();
    };
    if (Number(ctx.get("content-length")) > LIMIT) { refuse(413); return; }
    if (ctx.get("content-type").split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      refuse(415); return;
    }
    const original = ctx.req;
    const chunks: Buffer[] = [];
    let size = 0;
    // Do not use a flowing data listener: retain at most LIMIT bytes, even for chunked requests.
    const bounded = await new Promise<boolean>((resolve, reject) => {
      const cleanup = () => {
        original.removeListener("readable", read);
        original.removeListener("end", end);
        original.removeListener("error", fail);
        original.removeListener("aborted", abort);
      };
      const finish = (allowed: boolean) => { cleanup(); resolve(allowed); };
      const read = () => {
        let chunk: Buffer | null;
        while ((chunk = original.read(Math.min(4096, LIMIT - size || 1)) as Buffer | null) !== null) {
          if (chunk.length > LIMIT - size) { finish(false); return; }
          size += chunk.length;
          chunks.push(chunk);
        }
      };
      const end = () => finish(true);
      const fail = (error: Error) => { cleanup(); reject(error); };
      const abort = () => fail(Object.assign(new Error("Request aborted."), { status: 400 }));
      original.on("readable", read);
      original.once("end", end);
      original.once("error", fail);
      original.once("aborted", abort);
      read();
    });
    if (!bounded) { refuse(413); return; }
    // Replay the admitted bytes through the unchanged shared parser, preserving transport metadata.
    const replay = Object.assign(Readable.from(chunks), {
      headers: original.headers, socket: original.socket, method: original.method, url: original.url,
      httpVersion: original.httpVersion,
    }) as IncomingMessage;
    ctx.req = replay;
    ctx.request.req = replay;
    try { await next(); }
    catch (error) {
      // A parse failure carries the raw request text; never let personal form data reach error logs.
      if (error && typeof error === "object" && "body" in error) delete (error as { body?: unknown }).body;
      throw error;
    }
    finally { ctx.req = original; ctx.request.req = original; }
  };
}
