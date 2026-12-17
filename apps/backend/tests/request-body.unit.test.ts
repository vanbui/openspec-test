import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import middlewareConfig from "../config/middlewares";
import multipartCleanup from "../src/middlewares/csrm-multipart-cleanup";
import authoringBody from "../src/middlewares/lms-authoring-body";
import authoringBodyRestore from "../src/middlewares/lms-authoring-body-restore";
import importBody from "../src/middlewares/lms-import-body";
import publicBody from "../src/middlewares/lms-public-body";
import videoUploadBody from "../src/middlewares/lms-video-upload-body";
import multipartBoundary from "../src/middlewares/multipart-boundary";

/*
 * What every request body gets, case by case: the path, method, media type, size and framing against the answer. The
 * chain is the one config/middlewares.ts installs, from the error handler to the multipart cleanup, with Strapi's own
 * parser, so a change to a limit, a refusal or the order shows here.
 */

const coreRequire = createRequire(createRequire(require.resolve("@strapi/strapi")).resolve("@strapi/core"));
const Koa = coreRequire("koa");
const strapiMiddleware = (name: string) =>
  require(path.join(path.dirname(coreRequire.resolve("@strapi/core/package.json")), `dist/middlewares/${name}.js`)) as Record<string, MiddlewareFactory>;

type Middleware = (ctx: unknown, next: () => Promise<unknown>) => Promise<unknown>;
type MiddlewareFactory = (config: unknown, options: { strapi: Core.Strapi }) => Middleware;

const GLOBAL: Record<string, unknown> = {
  "global::multipart-boundary": multipartBoundary,
  "global::lms-public-body": publicBody,
  "global::lms-import-body": importBody,
  "global::lms-authoring-body": authoringBody,
  "global::lms-video-upload-body": videoUploadBody,
  "global::lms-authoring-body-restore": authoringBodyRestore,
  "global::csrm-multipart-cleanup": multipartCleanup,
};

const KIB = 1024;
const MIB = KIB * KIB;
const ID = "a".repeat(24);
const ADMIN_TOKEN = "admin-session-token";

const logged: unknown[] = [];
const strapi = {
  middleware: (name: string) => (config: unknown, options: { strapi: Core.Strapi }) => strapiMiddleware(name.replace("strapi::", ""))[name.replace("strapi::", "")](config, options),
  plugin: () => undefined,
  log: { error(error: unknown) { logged.push(error); }, warn() {}, info() {}, debug() {} },
  sessionManager: () => ({
    validateAccessToken: (token: string) => token === ADMIN_TOKEN ? { isValid: true, payload: { sessionId: "session-1", userId: "1" } } : { isValid: false },
    isSessionActive: async () => true,
  }),
  db: { query: () => ({ findOne: async () => ({ id: 1, isActive: true }) }) },
} as unknown as Core.Strapi;

/** The configured middlewares that handle a body, in their configured order. */
const FIRST = "global::multipart-boundary";
const LAST = "global::csrm-multipart-cleanup";
function configured(): { name: string; config: unknown }[] {
  const { env } = require(require.resolve("@strapi/utils", { paths: [path.dirname(require.resolve("@strapi/strapi"))] })) as { env: unknown };
  const entries = (middlewareConfig as unknown as (params: { env: unknown }) => (string | { name: string; config: unknown })[])({ env })
    .map((entry) => typeof entry === "string" ? { name: entry, config: {} } : entry);
  return entries.slice(entries.findIndex((entry) => entry.name === FIRST), entries.findIndex((entry) => entry.name === LAST) + 1);
}

type Request = {
  path: string; method?: string; type?: string | null; body?: Buffer | string;
  /** Sent without a length, as the web applications send a form. */
  chunked?: boolean;
  /** A declared length that differs from the bytes sent. */
  declared?: number;
  auth?: string | null; lms?: boolean;
};
type Answer = { status: number; name?: string; message?: string; parsed?: unknown; files?: string[]; /** The route saw a stand-in for the request, not the request itself. */ standIn?: true };

async function withServer<T>(work: (port: number, temporary: string[]) => Promise<T>): Promise<T> {
  const temporary: string[] = [];
  const app = new Koa();
  app.silent = true;
  app.context.payloadTooLarge = function (this: { status: number; body: unknown }, message: string) {
    this.status = 413;
    this.body = { data: null, error: { status: 413, name: "PayloadTooLargeError", message, details: {} } };
  };
  app.use(strapi.middleware("strapi::errors")({}, { strapi }));
  for (const { name, config } of configured()) {
    const factory = (GLOBAL[name] ?? strapi.middleware(name as never)) as MiddlewareFactory;
    app.use(factory(config, { strapi }));
  }
  app.use(async (ctx: { req: http.IncomingMessage; request: { req: http.IncomingMessage; body?: unknown; files?: Record<string, unknown> }; body: unknown; state: object }) => {
    const files = Object.entries(ctx.request.files ?? {}).flatMap(([field, entry]) => (Array.isArray(entry) ? entry : [entry]) as { size: number; filepath: string }[])
      .map((file) => { temporary.push(file.filepath); return String(file.size); });
    const text = JSON.stringify(ctx.request.body);
    ctx.body = { parsed: text !== undefined && text.length > 200 ? text.length : ctx.request.body, files,
      original: ctx.req === ctx.request.req && ctx.req instanceof http.IncomingMessage };
  });
  const server: http.Server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try { return await work(address.port, temporary); }
  finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => { server.close(() => resolve()); });
  }
}

function send(port: number, input: Request): Promise<Answer> {
  const body = Buffer.isBuffer(input.body) ? input.body : Buffer.from(input.body ?? "");
  return new Promise((resolve, reject) => {
    let answered = false;
    const request = http.request({ host: "127.0.0.1", port, path: input.path, method: input.method ?? "POST", headers: {
      ...(input.type === null ? {} : { "content-type": input.type ?? "application/json" }),
      ...(input.chunked ? { "transfer-encoding": "chunked" } : { "content-length": String(input.declared ?? body.length) }),
      ...(input.auth === null ? {} : { authorization: `Bearer ${input.auth ?? ADMIN_TOKEN}` }),
    } }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => {
        answered = true;
        const json = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as { error?: { name: string; message: string }; parsed?: unknown; files?: string[]; original?: boolean };
        request.destroy();
        if (json.error) { resolve({ status: response.statusCode!, name: json.error.name, message: json.error.message }); return; }
        resolve({ status: response.statusCode!, parsed: json.parsed, ...(json.files?.length ? { files: json.files } : {}), ...(json.original ? {} : { standIn: true as const }) });
      });
    });
    request.on("error", (error: NodeJS.ErrnoException) => {
      // The server may answer and close before it has read everything.
      if (!answered && error.code !== "EPIPE" && error.code !== "ECONNRESET") reject(error);
    });
    if (input.declared !== undefined && input.declared > body.length) request.write(body.length ? body : "-");
    else request.end(body);
  });
}

const BOUNDARY = "----request-body-boundary";
const MULTIPART = `multipart/form-data; boundary=${BOUNDARY}`;
type Part = { name: string; file?: string; type?: string; data: Buffer | string };
const form = (...parts: Part[]) => Buffer.concat([...parts.flatMap((part) => [
  Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="${part.name}"${part.file ? `; filename="${part.file}"` : ""}\r\n${part.type ? `Content-Type: ${part.type}\r\n` : ""}\r\n`),
  Buffer.from(part.data), Buffer.from("\r\n")]), Buffer.from(`--${BOUNDARY}--\r\n`)]);
const file = (bytes: number, type = "text/csv", name = "file"): Part => ({ name, file: "upload.bin", type, data: Buffer.alloc(bytes, 97) });
/** A JSON string value that makes the whole document exactly `bytes` long. */
const json = (bytes: number) => `{"a":"${"x".repeat(bytes - 8)}"}`;

const ENROL = "/api/v1/lms/enrolments";
const FAMILY = "/api/v1/lms/family_enrolments";
const TESTS = "/lms/online-tests";
const PREVIEW = "/api/v1/lms/admin/imports/preview";
const EVIDENCE = `/api/v1/risks/${ID}/evidence`;
const OTHER = "/api/v1/risks";

const multipart = (url: string, parts: Part[], more: Partial<Request> = {}): Request => ({ path: url, type: MULTIPART, body: form(...parts), ...more });
const over = (url: string, declared: number, more: Partial<Request> = {}): Request => ({ path: url, type: MULTIPART, declared, ...more });

/** The route ran. A long body is given by the length of its JSON. */
const accepted = (parsed: unknown, more: Partial<Answer> = {}): Answer => ({ status: 200, parsed, ...more });
const TOO_LARGE: Answer = { status: 413, name: "PayloadTooLargeError", message: "The request body exceeds the permitted size." };
const WRONG_TYPE: Answer = { status: 415, name: "UnsupportedMediaTypeError", message: "The request media type is unsupported." };
const SHARED_NOT_JSON: Answer = { status: 400, name: "SyntaxError", message: "Unexpected end of JSON input" };
const NOT_JSON: Answer = { status: 400, name: "ValidationError", message: "The request body is not valid JSON." };
const SHARED_TOO_LARGE: Answer = { status: 413, name: "PayloadTooLargeError", message: "request entity too large" };
const FILE_TOO_BIG: Answer = { status: 413, name: "PayloadTooLargeError", message: "FileTooBig" };
const NOT_MULTIPART: Answer = { status: 400, name: "ValidationError", message: "The import request is not valid multipart form data." };
const NO_SESSION: Answer = { status: 401, name: "UnauthorizedError", message: "Missing or invalid credentials" };

const CASES: [string, Request, Answer][] = [
  // The public forms: 16 KiB of JSON, and nothing else.
  ["public form at its limit", { path: ENROL, body: json(16 * KIB), auth: null }, accepted(16384, { standIn: true })],
  ["public form one byte over", { path: ENROL, body: json(16 * KIB + 1), auth: null }, TOO_LARGE],
  ["public form at its limit, chunked", { path: ENROL, body: json(16 * KIB), chunked: true, auth: null }, accepted(16384, { standIn: true })],
  ["public form one byte over, chunked", { path: ENROL, body: json(16 * KIB + 1), chunked: true, auth: null }, TOO_LARGE],
  ["family form at its limit", { path: FAMILY, body: json(16 * KIB), auth: null }, accepted(16384, { standIn: true })],
  ["family form one byte over", { path: FAMILY, body: json(16 * KIB + 1), auth: null }, TOO_LARGE],
  ["public form in capitals with a slash, over", { path: `${ENROL.toUpperCase()}/`, body: json(16 * KIB + 1), auth: null }, TOO_LARGE],
  ["public form over with LMS off", { path: ENROL, body: json(16 * KIB + 1), lms: false }, TOO_LARGE],
  ["public form as text", { path: ENROL, type: "text/plain", body: "a" }, WRONG_TYPE],
  ["public form urlencoded", { path: ENROL, type: "application/x-www-form-urlencoded", body: "a=1" }, WRONG_TYPE],
  ["public form with no type", { path: ENROL, type: null, body: "{}" }, WRONG_TYPE],
  ["public form as multipart", multipart(ENROL, [file(1)]), WRONG_TYPE],
  ["public form too large and the wrong type", { path: ENROL, type: "text/plain", body: "x".repeat(16 * KIB + 1) }, TOO_LARGE],
  ["public form with a charset", { path: ENROL, type: "Application/JSON; charset=utf-8", body: "{\"a\":1}" }, accepted({ a: 1 }, { standIn: true })],
  ["public form, broken JSON", { path: ENROL, body: "{\"a\":" }, SHARED_NOT_JSON],
  ["public form, empty", { path: ENROL, body: "" }, accepted({}, { standIn: true })],
  ["a PUT to the public form's path", { path: ENROL, method: "PUT", body: json(16 * KIB + 1) }, accepted(16385)],

  // Authoring: 4 MiB of JSON with LMS on and an Authorization header, or the shared limit.
  ["authoring at its limit", { path: TESTS, body: json(4 * MIB) }, accepted(4194304)],
  ["authoring one byte over", { path: TESTS, body: json(4 * MIB + 1) }, TOO_LARGE],
  ["authoring at its limit, chunked", { path: TESTS, body: json(4 * MIB), chunked: true }, accepted(4194304)],
  ["authoring one byte over, chunked", { path: TESTS, body: json(4 * MIB + 1), chunked: true }, TOO_LARGE],
  ["authoring update at its limit", { path: `${TESTS}/${ID}`, method: "PUT", body: json(4 * MIB) }, accepted(4194304)],
  ["authoring reset at its limit", { path: `${TESTS}/${ID}/reset`, body: json(4 * MIB) }, accepted(4194304)],
  ["authoring in capitals with a slash", { path: `${TESTS.toUpperCase()}/`, body: json(2 * MIB) }, accepted(2097152)],
  ["authoring, broken JSON", { path: TESTS, body: "{\"a\":" }, NOT_JSON],
  ["authoring, empty", { path: TESTS, body: "" }, NOT_JSON],
  ["authoring, a JSON value that is no object", { path: TESTS, body: "7" }, accepted(7)],
  ["authoring with a charset", { path: TESTS, type: "application/json; charset=utf-8", body: json(2 * MIB) }, accepted(2097152)],
  ["authoring without Authorization", { path: TESTS, body: json(2 * MIB), auth: null }, SHARED_TOO_LARGE],
  ["authoring with LMS off", { path: TESTS, body: json(2 * MIB), lms: false }, SHARED_TOO_LARGE],
  ["authoring as a PATCH", { path: `${TESTS}/${ID}`, method: "PATCH", body: json(2 * MIB) }, SHARED_TOO_LARGE],
  ["authoring with a short id", { path: `${TESTS}/abc`, method: "PUT", body: json(2 * MIB) }, SHARED_TOO_LARGE],
  ["authoring as text", { path: TESTS, type: "text/plain", body: "x".repeat(2 * MIB) }, SHARED_TOO_LARGE],

  // Every other path: Strapi's parser as configured.
  ["shared JSON at 1 MiB", { path: OTHER, body: json(MIB) }, accepted(1048576)],
  ["shared JSON one byte over", { path: OTHER, body: json(MIB + 1) }, SHARED_TOO_LARGE],
  ["shared JSON one byte over, chunked", { path: OTHER, body: json(MIB + 1), chunked: true }, SHARED_TOO_LARGE],
  ["shared JSON, broken", { path: OTHER, body: "{\"a\":" }, SHARED_NOT_JSON],
  ["shared form at 6 MiB", { path: OTHER, type: "application/x-www-form-urlencoded", body: `a=${"x".repeat(6 * MIB - 2)}` }, accepted(6291462)],
  ["shared form one byte over", { path: OTHER, type: "application/x-www-form-urlencoded", body: `a=${"x".repeat(6 * MIB - 1)}` }, SHARED_TOO_LARGE],
  ["shared DELETE", { path: OTHER, method: "DELETE", body: "{\"a\":1}" }, accepted({})],
  ["shared multipart", multipart(OTHER, [file(1)]), WRONG_TYPE],
  ["shared multipart, chunked", multipart(OTHER, [file(1)], { chunked: true }), WRONG_TYPE],
  ["shared multipart of another kind", { path: OTHER, type: "multipart/mixed; boundary=a", body: "a" }, WRONG_TYPE],

  // The import preview: one CSV of 2 MiB and one field of 4 KiB.
  ["import preview at its limit", multipart(PREVIEW, [{ name: "template", data: "classes" }, file(2 * MIB)]), accepted({ template: "classes" }, { files: ["2097152"] })],
  ["import preview one byte over", multipart(PREVIEW, [file(2 * MIB + 1)]), FILE_TOO_BIG],
  ["import preview one byte over, chunked", multipart(PREVIEW, [file(2 * MIB + 1)], { chunked: true }), FILE_TOO_BIG],
  ["import preview over its declared limit", over(PREVIEW, 3 * MIB + 1), TOO_LARGE],
  ["import preview with two files", multipart(PREVIEW, [file(1), file(1, "text/csv", "second")]), accepted({}, { files: ["1", "1"] })],
  ["import preview with two fields", multipart(PREVIEW, [{ name: "a", data: "1" }, { name: "b", data: "2" }, file(1)]), NOT_MULTIPART],
  ["import preview with a field at its limit", multipart(PREVIEW, [{ name: "a", data: "x".repeat(4096) }, file(1)]), accepted(4104, { files: ["1"] })],
  ["import preview with a field over its limit", multipart(PREVIEW, [{ name: "a", data: "x".repeat(4097) }, file(1)]), TOO_LARGE],
  ["import preview without a boundary", { path: PREVIEW, type: "multipart/form-data", body: "a" }, NOT_MULTIPART],
  ["import preview cut short", { path: PREVIEW, type: MULTIPART, body: form(file(10)).subarray(0, 60) }, NOT_MULTIPART],
  ["import preview in capitals with a slash", multipart(`${PREVIEW.toUpperCase()}/`, [file(2 * MIB + 1)]), FILE_TOO_BIG],
  ["import preview with LMS off and no caller", multipart(PREVIEW, [file(1)], { lms: false, auth: null }), accepted({}, { files: ["1"] })],
  ["import preview as a PUT", multipart(PREVIEW, [file(1)], { method: "PUT" }), WRONG_TYPE],
  ["import preview as JSON", { path: PREVIEW, body: "{\"a\":1}" }, accepted({ a: 1 })],

  // The other uploads: the route's own limit with 1 MiB for the framing.
  ["CSV import at its limit", multipart("/api/v1/controls/import", [file(5 * MIB)]), accepted({}, { files: ["5242880"] })],
  ["CSV import declared over", over("/api/v1/controls/import", 6 * MIB + 1), TOO_LARGE],
  ["CSV import over, chunked", multipart("/api/v1/controls/import", [file(6 * MIB + 1)], { chunked: true }), FILE_TOO_BIG],
  ["risk import declared over", over(`/api/v1/risk_assessments/${ID}/risk_imports/risks/commit`, 6 * MIB + 1), TOO_LARGE],
  ["attachment at its limit", multipart(`/api/v1/assessment_requests/${ID}/attachments`, [file(25 * MIB)]), accepted({}, { files: ["26214400"] })],
  ["attachment declared over", over(`/api/v1/assessment_requests/${ID}/attachments`, 26 * MIB + 1), TOO_LARGE],
  ["evidence at its limit, chunked", multipart(EVIDENCE, [file(25 * MIB)], { chunked: true }), accepted({}, { files: ["26214400"] })],
  ["evidence over, chunked", multipart(EVIDENCE, [file(26 * MIB + 1)], { chunked: true }), FILE_TOO_BIG],
  ["evidence as a PUT", multipart(EVIDENCE, [file(1)], { method: "PUT" }), WRONG_TYPE],
  ["test import declared over", over("/lms/online-tests/import", 21 * MIB + 1), TOO_LARGE],
  ["test import at its limit", multipart("/lms/online-tests/import", [file(20 * MIB)]), accepted({}, { files: ["20971520"] })],
  ["scan declared over", over("/lms/offline-exams/recognize", 51 * MIB + 1), TOO_LARGE],
  ["scan at its limit", multipart("/lms/offline-exams/recognize", [file(50 * MIB, "application/pdf")]), accepted({}, { files: ["52428800"] })],

  // The Media Library: an administrator's session, 50 MiB, and 500 MiB for a video with LMS on.
  ["Media Library, small image", multipart("/upload", [file(10, "image/png", "files")]), accepted({}, { files: ["10"] })],
  ["Media Library without a session", multipart("/upload", [file(10, "image/png", "files")], { auth: null }), NO_SESSION],
  ["Media Library with another token", multipart("/upload/files", [file(10, "image/png", "files")], { auth: "other" }), NO_SESSION],
  ["Media Library, large video", multipart("/upload", [file(50 * MIB + 1, "video/mp4", "files")]), accepted({}, { files: ["52428801"] })],
  ["Media Library, large video on a replacement", multipart("/upload/files/12/replace", [file(50 * MIB + 1, "video/mp4", "files")]), accepted({}, { files: ["52428801"] })],
  ["Media Library, large image", multipart("/upload", [file(50 * MIB + 1, "image/png", "files")]), TOO_LARGE],
  ["Media Library, large video with LMS off", multipart("/upload", [file(50 * MIB + 1, "video/mp4", "files")], { lms: false }), FILE_TOO_BIG],
  ["Media Library, large video, chunked", multipart("/upload", [file(50 * MIB + 1, "video/mp4", "files")], { chunked: true }), FILE_TOO_BIG],
  ["Media Library declared over", over("/upload", 501 * MIB + 1), TOO_LARGE],
  ["Media Library declared over without a session", over("/upload", 501 * MIB + 1, { auth: null }), TOO_LARGE],
];

test("the body middlewares keep their order around Strapi's parser", () => {
  assert.deepEqual(configured().map((entry) => entry.name), [FIRST, "global::lms-public-body", "global::lms-import-body", "global::lms-authoring-body",
    "global::lms-video-upload-body", "strapi::body", "global::lms-authoring-body-restore", LAST]);
});

test("each path, method, media type and size gets its answer, and no temporary file stays", async (t) => {
  const previous = process.env.IDAMBOX_APP_LMS_ENABLED;
  // Strapi's error middleware logs through the global.
  const holder = globalThis as { strapi?: unknown };
  const globalStrapi = holder.strapi;
  holder.strapi = strapi;
  try {
    await withServer(async (port, temporary) => {
      for (const [title, request, expected] of CASES) {
        await t.test(title, async () => {
          process.env.IDAMBOX_APP_LMS_ENABLED = request.lms === false ? "false" : "true";
          const answer = await send(port, request);
          assert.deepEqual(answer, expected);
        });
      }
      // Strapi's error handler logs what it can't name, and a parse error carries the request's text.
      logged.length = 0;
      await send(port, { path: ENROL, body: "{\"guardian\":\"Private Name\"" });
      await send(port, { path: TESTS, body: "{\"question\":\"Private Name\"" });
      assert.ok(!JSON.stringify(logged.map((error) => ({ ...(error as object) }))).includes("Private Name"), "a refused body reached the log");

      for (let attempt = 0; attempt < 100 && temporary.some((location) => existsSync(location)); attempt++) await new Promise((resolve) => setTimeout(resolve, 20));
      assert.deepEqual(temporary.filter((location) => existsSync(location)), []);
    });
  } finally {
    holder.strapi = globalStrapi;
    if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous;
  }
});
