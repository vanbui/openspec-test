import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { once } from "node:events";
import http from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import videoUploadBody from "../src/middlewares/lms-video-upload-body";
import authoringBodyRestore from "../src/middlewares/lms-authoring-body-restore";
import middlewareConfig from "../config/middlewares";

/*
 * Quick task 261119-cxl (D-02): only an LMS-on, authenticated admin Media Library video upload gets the 500 MiB
 * parser. The real Strapi body factory parses; every other request keeps the production strapi::body limits.
 */

const coreRequire = createRequire(createRequire(require.resolve("@strapi/strapi")).resolve("@strapi/core"));
const Koa = coreRequire("koa");
const bodyFactory = require(path.join(path.dirname(coreRequire.resolve("@strapi/core/package.json")), "dist/middlewares/body.js")).body;
const MIB = 1_048_576;
const VIDEO = Buffer.alloc(60 * MIB, 7);

type Seen = { files: { field: string; size: number; mimetype: string; filepath: string }[]; body: unknown };
type Middleware = (ctx: unknown, next: () => Promise<unknown>) => Promise<unknown>;

function productionBodyConfig(): unknown {
  const { env } = require(require.resolve("@strapi/utils", { paths: [path.dirname(require.resolve("@strapi/strapi"))] })) as { env: unknown };
  const entry = (middlewareConfig as unknown as (params: { env: unknown }) => unknown[])({ env })
    .find((candidate) => typeof candidate === "object" && (candidate as { name?: string }).name === "strapi::body") as { config: unknown };
  return entry.config;
}

/** The admin session the stubbed session manager accepts: token, session and user, each switchable per test. */
const ADMIN_TOKEN = "admin-session-token";
type AdminFixture = { sessionActive: boolean; userActive: boolean | null };

async function serve(run: (url: string, state: { dedicated: number; seen: Seen[] }) => Promise<void>,
  admin: AdminFixture = { sessionActive: true, userActive: true }) {
  const state = { dedicated: 0, seen: [] as Seen[] };
  // The dedicated parser is the same factory Strapi installs; count its use.
  const strapi = { middleware: () => (config: unknown, options: unknown) => {
    const parser = bodyFactory(config, options) as Middleware;
    return (ctx: unknown, next: () => Promise<unknown>) => { state.dedicated++; return parser(ctx, next); };
  }, plugin: () => undefined,
  // Strapi's admin session manager, as the admin auth strategy uses it (@strapi/admin strategies/admin).
  sessionManager: (origin: string) => ({
    validateAccessToken: (token: string) => origin === "admin" && token === ADMIN_TOKEN
      ? { isValid: true, payload: { sessionId: "session-1", userId: "1" } } : { isValid: false },
    isSessionActive: async (sessionId: string) => admin.sessionActive && sessionId === "session-1",
  }),
  db: { query: (uid: string) => ({ findOne: async ({ where }: { where: { id: unknown } }) =>
    uid === "admin::user" && where.id === 1 && admin.userActive !== null ? { id: 1, isActive: admin.userActive } : null }) },
  } as unknown as Core.Strapi;
  const app = new Koa();
  // Strapi's context helper the body middleware answers oversize files with.
  app.context.payloadTooLarge = function (this: { status: number; body: unknown }) {
    this.status = 413;
    this.body = { data: null, error: { status: 413, name: "PayloadTooLargeError", message: "FileTooBig", details: {} } };
  };
  app.use(videoUploadBody({}, { strapi }));
  app.use(bodyFactory(productionBodyConfig(), { strapi }));
  app.use(authoringBodyRestore());
  app.use(async (ctx: { request: { files?: Record<string, unknown>; body?: unknown }; body: unknown }) => {
    const files = Object.entries(ctx.request.files ?? {}).flatMap(([field, entry]) => (Array.isArray(entry) ? entry : [entry])
      .map((file: { size: number; mimetype: string; filepath: string }) => ({ field, size: file.size, mimetype: file.mimetype, filepath: file.filepath })));
    const seen = { files, body: ctx.request.body };
    state.seen.push(seen);
    ctx.body = { files: files.map(({ field, size, mimetype }) => ({ field, size, mimetype })), body: ctx.request.body };
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try { await run(`http://127.0.0.1:${address.port}`, state); }
  finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error?: Error) => error ? reject(error) : resolve()));
  }
}

function multipart(parts: { name: string; filename?: string; type?: string; data: Buffer | string }[]) {
  const boundary = "----lms-video-upload-boundary";
  const chunks: Buffer[] = [];
  for (const part of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${part.name}"${part.filename ? `; filename="${part.filename}"` : ""}\r\n`
      + (part.type ? `Content-Type: ${part.type}\r\n` : "") + "\r\n"));
    chunks.push(Buffer.isBuffer(part.data) ? part.data : Buffer.from(part.data));
    chunks.push(Buffer.from("\r\n"));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), type: `multipart/form-data; boundary=${boundary}` };
}

const upload = (file: Buffer, type = "video/mp4") => multipart([
  { name: "fileInfo", data: JSON.stringify({ name: "Lecture", caption: null }) },
  { name: "files", filename: "lecture.mp4", type, data: file },
]);

/** Sends the whole body and resolves on the response, even if the server answers before reading everything. */
function send(url: string, options: { path?: string; body: Buffer; type: string; authorization?: boolean | string }) {
  return new Promise<{ status: number; json: unknown }>((resolve, reject) => {
    const request = http.request(`${url}${options.path ?? "/upload"}`, { method: "POST", headers: {
      "content-type": options.type, "content-length": String(options.body.length),
      ...(options.authorization === false ? {} : { authorization: typeof options.authorization === "string" ? options.authorization : `Bearer ${ADMIN_TOKEN}` }),
    } }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let json: unknown = text;
        try { json = JSON.parse(text); } catch { /* not JSON */ }
        resolve({ status: response.statusCode!, json });
        request.destroy();
      });
    });
    request.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EPIPE" || error.code === "ECONNRESET") return;
      reject(error);
    });
    request.end(options.body);
  });
}

async function withLms<T>(enabled: boolean, work: () => Promise<T>): Promise<T> {
  const previous = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = enabled ? "true" : "false";
  try { return await work(); }
  finally { if (previous === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = previous; }
}

async function gone(file: string): Promise<boolean> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (!existsSync(file)) return true;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return false;
}

for (const route of ["/upload", "/upload/files", "/upload/files/12/replace"]) test(`with LMS on, an authenticated 60 MiB video upload to ${route} is parsed in full and its temporary file removed`, async () => {
  await withLms(true, () => serve(async (url, state) => {
    const { body, type } = upload(VIDEO);
    const response = await send(url, { body, type, path: route });
    assert.equal(response.status, 200, JSON.stringify(response.json));
    assert.deepEqual(response.json, { files: [{ field: "files", size: VIDEO.length, mimetype: "video/mp4" }],
      body: { fileInfo: JSON.stringify({ name: "Lecture", caption: null }) } });
    assert.equal(state.dedicated, 1);
    assert.ok(await gone(state.seen[0].files[0].filepath), "the temporary file is removed after the response");
  }));
});

test("the same upload keeps the global limit with LMS off, without Authorization, and on any other path", async () => {
  const { body, type } = upload(VIDEO);
  await withLms(false, () => serve(async (url, state) => {
    assert.equal((await send(url, { body, type })).status, 413);
    assert.equal(state.dedicated, 0);
    assert.equal(state.seen.length, 0);
  }));
  await withLms(true, () => serve(async (url, state) => {
    assert.equal((await send(url, { body, type, authorization: false })).status, 413);
    assert.equal((await send(url, { body, type, path: "/api/v1/csrm/attachments" })).status, 413);
    assert.equal((await send(url, { body, type, path: "/upload/files/12" })).status, 413);
    assert.equal(state.dedicated, 0);
    assert.equal(state.seen.length, 0);
  }));
});

test("with LMS on, a 60 MiB non-video part to /upload is refused and never reaches the route", async () => {
  await withLms(true, () => serve(async (url, state) => {
    const { body, type } = upload(VIDEO, "application/pdf");
    const response = await send(url, { body, type });
    assert.equal(response.status, 413);
    assert.deepEqual(response.json, { data: null, error: { status: 413, name: "PayloadTooLargeError",
      message: "The request body exceeds the permitted size.", details: {} } });
    assert.equal(state.dedicated, 1);
    assert.equal(state.seen.length, 0);
  }));
});

test("a declared length above 500 MiB plus 1 MiB is refused before the body is read", async () => {
  await withLms(true, () => serve(async (url, state) => {
    const { port } = new URL(url);
    const socket = net.connect(Number(port), "127.0.0.1");
    await once(socket, "connect");
    const declared = 524_288_000 + MIB + 1;
    socket.write(`POST /upload HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer admin-session-token\r\n`
      + `Content-Type: multipart/form-data; boundary=x\r\nContent-Length: ${declared}\r\n\r\n--x\r\n`);
    const [chunk] = await once(socket, "data") as [Buffer];
    socket.destroy();
    assert.match(chunk.toString("latin1"), /^HTTP\/1\.1 413 /);
    assert.equal(state.dedicated, 0, "the dedicated parser never starts");
    assert.equal(state.seen.length, 0);
  }));
});

test("a small upload to /upload is parsed by strapi::body exactly as before", async () => {
  await withLms(true, () => serve(async (url, state) => {
    const small = Buffer.alloc(1024, 3);
    const { body, type } = upload(small);
    const response = await send(url, { body, type });
    assert.equal(response.status, 200);
    assert.deepEqual(response.json, { files: [{ field: "files", size: 1024, mimetype: "video/mp4" }],
      body: { fileInfo: JSON.stringify({ name: "Lecture", caption: null }) } });
    assert.equal(state.dedicated, 0, "the dedicated parser is not used");
  }));
});

test("F1: a large upload whose Authorization is not an active admin session never reaches the 500 MiB parser", async () => {
  const { body, type } = upload(VIDEO);
  await withLms(true, () => serve(async (url, state) => {
    for (const authorization of ["Bearer forged-token", "Basic YWRtaW46YWRtaW4=", "Bearer", `Bearer ${ADMIN_TOKEN} extra`]) {
      assert.equal((await send(url, { body, type, authorization })).status, 413, authorization);
    }
    assert.equal(state.dedicated, 0, "the dedicated parser never starts");
    assert.equal(state.seen.length, 0);
  }));
  for (const admin of [{ sessionActive: false, userActive: true }, { sessionActive: true, userActive: false },
    { sessionActive: true, userActive: null }]) {
    await withLms(true, () => serve(async (url, state) => {
      assert.equal((await send(url, { body, type })).status, 413, JSON.stringify(admin));
      assert.equal(state.dedicated, 0, JSON.stringify(admin));
      assert.equal(state.seen.length, 0);
    }, admin));
  }
});
