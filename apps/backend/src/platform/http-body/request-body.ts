import type { Core } from "@strapi/strapi";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";

/*
 * Request bodies that don't go straight to Strapi's parser (ADR 0015). strapi::body has one limit for every path and runs
 * before authentication. The middlewares built here sit in front of it: they refuse a body, hold it to a lower limit, or
 * parse a larger one themselves. The limits are in src/bootstrap/request-bodies.ts, and no body is ever logged.
 */

export type BodyMiddleware = Exclude<ReturnType<ReturnType<Core.Strapi["middleware"]>>, void>;
export type BodyContext = Parameters<BodyMiddleware>[0];
type Next = () => Promise<unknown>;

/** Room for the multipart framing and the form fields sent beside a file. */
export const FRAMING_BYTES = 1_048_576;

const REFUSALS = {
  400: ["ValidationError", "The request body is not valid JSON."],
  401: ["UnauthorizedError", "Missing or invalid credentials"],
  413: ["PayloadTooLargeError", "The request body exceeds the permitted size."],
  415: ["UnsupportedMediaTypeError", "The request media type is unsupported."],
} as const;

/** The router matches paths case-insensitively and with a trailing slash, so a path is compared in this form. */
export const routePath = (path: string): string => path.toLowerCase().replace(/\/+$/, "");

/** The media type without its parameters. */
export const mediaType = (ctx: BodyContext): string => ctx.get("content-type").split(";", 1)[0].trim().toLowerCase();

/** Answers with a refusal and discards what is still arriving without keeping it. */
export function refuseBody(ctx: BodyContext, status: keyof typeof REFUSALS, message: string = REFUSALS[status][1]): void {
  ctx.status = status;
  ctx.body = { data: null, error: { status, name: REFUSALS[status][0], message, details: {} } };
  ctx.req.resume();
}

/** The body, or null once it has more than `limit` bytes. It keeps at most `limit` bytes, with or without a declared length. */
function readBounded(request: IncomingMessage, limit: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const settle = (act: () => void) => {
      request.removeListener("readable", read);
      request.removeListener("end", end);
      request.removeListener("error", fail);
      request.removeListener("aborted", abort);
      act();
    };
    // Reads on demand: a flowing data listener would take whatever arrives.
    const read = () => {
      let chunk: Buffer | null;
      while ((chunk = request.read(Math.min(65_536, limit - size || 1)) as Buffer | null) !== null) {
        if (chunk.length > limit - size) { settle(() => resolve(null)); return; }
        size += chunk.length;
        chunks.push(chunk);
      }
    };
    const end = () => settle(() => resolve(Buffer.concat(chunks)));
    const fail = (error: Error) => settle(() => reject(error));
    const abort = () => fail(Object.assign(new Error("Request aborted."), { status: 400 }));
    request.on("readable", read);
    request.once("end", end);
    request.once("error", fail);
    request.once("aborted", abort);
    read();
  });
}

/** Runs `next` with a stand-in for the request that carries `bytes`, and puts the request back afterwards. */
async function withStandIn(ctx: BodyContext, bytes: Buffer | null, next: Next): Promise<void> {
  const original = ctx.req;
  const headers = { ...original.headers };
  // With nothing to read and no type, strapi::body parses nothing.
  if (!bytes) { delete headers["content-type"]; delete headers["content-length"]; }
  const standIn = Object.assign(Readable.from(bytes?.length ? [bytes] : []), {
    headers, socket: original.socket, method: original.method, url: original.url, httpVersion: original.httpVersion,
  }) as IncomingMessage;
  ctx.req = standIn;
  ctx.request.req = standIn;
  try { await next(); }
  finally { ctx.req = original; ctx.request.req = original; }
}

const PARSED = Symbol("idambox.parsed-body");
type ParsedState = { [PARSED]?: { body: unknown; req: IncomingMessage } };

/** Carries a body that is already parsed past strapi::body. `restoreParsedBody` picks it up on the other side. */
async function passParser(ctx: BodyContext, body: unknown, next: Next): Promise<void> {
  const state = ctx.state as ParsedState;
  state[PARSED] = { body, req: ctx.req };
  try { await withStandIn(ctx, null, next); }
  finally { delete state[PARSED]; }
}

/** Runs after strapi::body: gives the route the body that was parsed before it, and the original request. */
export function restoreParsedBody(): BodyMiddleware {
  return async (ctx: BodyContext, next: Next): Promise<void> => {
    const parsed = (ctx.state as ParsedState)[PARSED];
    if (parsed) {
      ctx.request.body = parsed.body;
      ctx.req = parsed.req;
      ctx.request.req = parsed.req;
    }
    await next();
  };
}

type JsonRule = { bytes: number; applies: (ctx: BodyContext) => boolean };

/** Takes only JSON of at most `bytes`, which strapi::body then parses. */
export function lowerJsonLimit(rule: JsonRule): BodyMiddleware {
  return async (ctx: BodyContext, next: Next): Promise<void> => {
    if (!rule.applies(ctx)) { await next(); return; }
    if (Number(ctx.get("content-length")) > rule.bytes) { refuseBody(ctx, 413); return; }
    if (mediaType(ctx) !== "application/json") { refuseBody(ctx, 415); return; }
    const bytes = await readBounded(ctx.req, rule.bytes);
    if (!bytes) { refuseBody(ctx, 413); return; }
    try { await withStandIn(ctx, bytes, next); }
    catch (error) {
      // A parse failure carries the raw request text; never let personal form data reach error logs.
      if (error && typeof error === "object" && "body" in error) delete (error as { body?: unknown }).body;
      throw error;
    }
  };
}

/** Parses JSON of at most `bytes` here, above the shared limit. Any other request keeps the shared parser. */
export function higherJsonLimit(rule: JsonRule): BodyMiddleware {
  return async (ctx: BodyContext, next: Next): Promise<void> => {
    if (!rule.applies(ctx) || mediaType(ctx) !== "application/json") { await next(); return; }
    if (Number(ctx.get("content-length")) > rule.bytes) { refuseBody(ctx, 413); return; }
    const bytes = await readBounded(ctx.req, rule.bytes);
    if (!bytes) { refuseBody(ctx, 413); return; }
    let body: unknown;
    try { body = JSON.parse(bytes.toString("utf8")); }
    catch { refuseBody(ctx, 400); return; }
    await passParser(ctx, body, next);
  };
}

type FormRule = {
  /** The configuration of the form's own strapi::body. */
  parser: Record<string, unknown>;
  applies: (ctx: BodyContext) => boolean | Promise<boolean>;
  /** The most bytes the request may declare. Without it the parser's own limits decide. */
  bytes?: number;
  /** Answers an error of the parser, or returns false to let it through. */
  refuseError?: (ctx: BodyContext, error: unknown) => boolean;
  /** Answers a form that was parsed but isn't allowed, or returns false to accept it. */
  refuseForm?: (ctx: BodyContext) => boolean | Promise<boolean>;
};

/** Parses a multipart form here, with Strapi's parser under limits of its own. */
export function ownFormLimits(strapi: Core.Strapi, rule: FormRule): BodyMiddleware {
  const parse = strapi.middleware("strapi::body")(rule.parser, { strapi });
  if (typeof parse !== "function") throw new Error("A multipart form requires the installed body parser.");
  return async (ctx: BodyContext, next: Next): Promise<void> => {
    if (mediaType(ctx) !== "multipart/form-data" || !(await rule.applies(ctx))) { await next(); return; }
    if (rule.bytes !== undefined && Number(ctx.get("content-length")) > rule.bytes) { refuseBody(ctx, 413); return; }
    let parsed = false;
    try {
      await parse(ctx, async () => {
        parsed = true;
        if (await rule.refuseForm?.(ctx)) return;
        await passParser(ctx, ctx.request.body, next);
      });
    } catch (error) {
      if (parsed || !rule.refuseError?.(ctx, error)) throw error;
    }
  };
}
