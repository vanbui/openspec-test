import type { Core } from "@strapi/strapi";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { isApplicationEnabled } from "../platform/application-config";
import { AUTHORING_PAYLOAD_LIMIT_BYTES } from "../lms/authoring/service";

type BodyParser = Exclude<ReturnType<ReturnType<Core.Strapi["middleware"]>>, void>;
type Context = Parameters<BodyParser>[0];
const AUTHORING_PATH = /^\/lms\/online-tests(?:\/[a-z0-9]{24}(?:\/reset)?)?$/;
/** Hand-off to global::lms-authoring-body-restore, which runs after strapi::body. */
export const AUTHORING_BODY = Symbol("lms.authoring.body");
type Parsed = { body: unknown; req: IncomingMessage };
export type AuthoringBodyState = { [AUTHORING_BODY]?: Parsed };

function envelope(ctx: Context, status: 400 | 413) {
  ctx.status = status;
  ctx.body = { data: null, error: { status, name: status === 413 ? "PayloadTooLargeError" : "ValidationError",
    message: status === 413 ? "The request body exceeds the permitted size." : "The request body is not valid JSON.", details: {} } };
}

/**
 * B-WR-05: authoring saves (POST/PUT /lms/online-tests[/:id[/reset]]) may carry up to the 4 MiB authoring payload
 * limit. Only these requests, with LMS on, JSON and an Authorization header, are parsed here; strapi::body then sees
 * an empty replay and every other request keeps the shared parser and its 1 MiB JSON limit. The body is never logged.
 */
export default function authoringBody() {
  return async (ctx: Context, next: () => Promise<unknown>): Promise<void> => {
    if (!isApplicationEnabled("lms") || (ctx.method !== "POST" && ctx.method !== "PUT")
      || !AUTHORING_PATH.test(ctx.path.toLowerCase().replace(/\/+$/, ""))
      || ctx.get("content-type").split(";", 1)[0].trim().toLowerCase() !== "application/json" || !ctx.get("authorization")) {
      await next();
      return;
    }
    const refuse = (status: 400 | 413) => { envelope(ctx, status); ctx.req.resume(); };
    if (Number(ctx.get("content-length")) > AUTHORING_PAYLOAD_LIMIT_BYTES) { refuse(413); return; }
    const original = ctx.req;
    const chunks: Buffer[] = [];
    let size = 0;
    // No flowing data listener: retain at most the limit, even for chunked requests.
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
        while ((chunk = original.read(Math.min(65_536, AUTHORING_PAYLOAD_LIMIT_BYTES - size || 1)) as Buffer | null) !== null) {
          if (chunk.length > AUTHORING_PAYLOAD_LIMIT_BYTES - size) { finish(false); return; }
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
    let body: unknown;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
    catch { envelope(ctx, 400); return; }
    // strapi::body sees an empty, untyped replay and parses nothing; the restore step puts the parsed body back.
    const headers = { ...original.headers };
    delete headers["content-type"];
    delete headers["content-length"];
    const replay = Object.assign(Readable.from([]), {
      headers, socket: original.socket, method: original.method, url: original.url, httpVersion: original.httpVersion,
    }) as IncomingMessage;
    (ctx.state as AuthoringBodyState)[AUTHORING_BODY] = { body, req: original };
    ctx.req = replay;
    ctx.request.req = replay;
    try { await next(); }
    finally { ctx.req = original; ctx.request.req = original; delete (ctx.state as AuthoringBodyState)[AUTHORING_BODY]; }
  };
}
