import assert from "node:assert/strict";
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import middlewareConfig from "../config/middlewares";
import { UPLOAD_ROUTES } from "../src/bootstrap/request-bodies";
import multipartBoundary from "../src/middlewares/multipart-boundary";
import { multipartLimit } from "../src/platform/http-body/uploads";

/* Platform D-11: an upload is refused before any parser reads it, unless its route takes files and it fits. */

const Koa = createRequire(createRequire(require.resolve("@strapi/strapi")).resolve("@strapi/core"))("koa");
const MIB = 1_048_576;
const ID = "a".repeat(24);
const refusal = (request: Parameters<typeof multipartLimit>[1]) => {
  const limit = multipartLimit(UPLOAD_ROUTES, request);
  return "refused" in limit ? limit.refused : null;
};

/** Each file that reads uploaded files, with one path per route it serves and the largest file that route documents. */
const READERS: Record<string, [string, number][]> = {
  "api/csrm-administration/controllers/csrm-administration.ts": ["risk_types", "controls", "information_systems", "information_assets"]
    .flatMap((segment) => ["", "/preview", "/error_report"].map((act): [string, number] => [`/api/v1/${segment}/import${act}`, 5 * MIB])),
  "api/csrm-assessment/controllers/risk-table.ts": ["preview", "commit", "error_report"]
    .map((act): [string, number] => [`/api/v1/risk_assessments/${ID}/risk_imports/risks/${act}`, 5 * MIB]),
  "api/csrm-request-attachment/controllers/request-attachments.ts": [[`/api/v1/assessment_requests/${ID}/attachments`, 25 * MIB]],
  "api/csrm-treatment-evidence/controllers/treatment-evidence.ts": [[`/api/v1/risks/${ID}/evidence`, 25 * MIB]],
  "api/lms-import-preview/controllers/admin.ts": [["/api/v1/lms/admin/imports/preview", 2 * MIB]],
  "lms/authoring/routes.ts": [["/lms/online-tests/import", 20 * MIB]],
  "lms/omr/routes.ts": [["/lms/offline-exams/recognize", 50 * MIB]],
};

test("the upload routes are exactly the ones whose code reads files, and the Media Library", () => {
  const source = path.join(process.cwd(), "src");
  const readers = readdirSync(source, { recursive: true, encoding: "utf8" })
    .map((file) => file.split("\\").join("/"))
    .filter((file) => file.endsWith(".ts") && !file.startsWith("middlewares/") && /\brequest\.files\b/.test(readFileSync(path.join(source, file), "utf8")));
  assert.deepEqual(readers.sort(), Object.keys(READERS).sort(), "add the new reader's routes to UPLOAD_ROUTES and here");
  const paths: [string, number][] = [...Object.values(READERS).flat(), ...["/upload", "/upload/files", "/upload/files/12/replace"].map((url): [string, number] => [url, 500 * MIB])];
  for (const [url, fileBytes] of paths) {
    const matches = UPLOAD_ROUTES.filter((route) => route.path.test(url));
    assert.equal(matches.length, 1, url);
    assert.equal(matches[0].fileBytes, fileBytes, url);
  }
  for (const route of UPLOAD_ROUTES) assert.ok(paths.some(([url]) => route.path.test(url)), String(route.path));
});

test("a route's own limit applies, with room for the framing, however the path is written", () => {
  const post = (url: string, length: number | string) => refusal({ method: "POST", path: url, length: String(length) });
  const upload = `/api/v1/assessment_requests/${ID}/attachments`;
  assert.equal(post(upload, 25 * MIB + 500), null);
  assert.equal(post(upload, 26 * MIB), null);
  assert.equal(post(upload, 26 * MIB + 1), 413);
  assert.equal(post(`${upload.toUpperCase()}/`, 26 * MIB + 1), 413);
  assert.equal(post(`${upload.toUpperCase()}/`, 10), null);
  assert.equal(post("/api/v1/controls/import", 7 * MIB), 413);
  assert.equal(post("/upload", 60 * MIB), null);
  // No declared length, as the web applications send it: let through, and counted while it is read.
  const unknown = multipartLimit(UPLOAD_ROUTES, { method: "POST", path: upload, length: "" });
  assert.equal("bytes" in unknown && unknown.bytes, 26 * MIB);
});

test("every other path and method refuses a multipart body", () => {
  for (const url of ["/", "/api/v1/risks", `/api/v1/assessment_requests/${ID}/attachments/${ID}/removal`, "/api/upload",
    "/admin/login", "/upload/files/12", "/upload/files/1/2/replace", "/upload/actions/upload-from-urls", "/api/v1/lms/enrolments", `/x/api/v1/risks/${ID}/evidence`, "/api/v1/risks/a/b/evidence"]) {
    assert.equal(refusal({ method: "POST", path: url, length: "10" }), 415, url);
  }
  for (const method of ["PUT", "PATCH", "DELETE", "GET"]) {
    assert.equal(refusal({ method, path: `/api/v1/risks/${ID}/evidence`, length: "10" }), 415, method);
  }
});

test("the guard runs before every parser", () => {
  const names = (middlewareConfig as unknown as (params: { env: unknown }) => unknown[])({ env: (_key: string, fallback: unknown) => fallback })
    .map((entry) => typeof entry === "string" ? entry : (entry as { name: string }).name);
  const guard = names.indexOf("global::multipart-boundary");
  assert.ok(guard > names.indexOf("strapi::errors"));
  for (const parser of ["global::lms-import-body", "global::lms-video-upload-body", "strapi::body"]) assert.ok(guard < names.indexOf(parser), parser);
});

test("a refused upload is answered while its body is still arriving, and nothing downstream runs", async () => {
  const app = new Koa();
  let reached = 0;
  const strapi = {
    sessionManager: () => ({ validateAccessToken: (token: string) => ({ isValid: token === "admin", payload: { sessionId: "s", userId: "1" } }), isSessionActive: async () => true }),
    db: { query: () => ({ findOne: async () => ({ isActive: true }) }) },
  } as unknown as Core.Strapi;
  app.use(multipartBoundary(undefined, { strapi }));
  app.use(async (ctx: { body: unknown }) => { reached += 1; ctx.body = "reached"; });
  const server = http.createServer(app.callback()).listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as net.AddressInfo;
  try {
    for (const type of ["multipart/form-data; boundary=x", " Multipart/Form-Data;boundary=x", "multipart/mixed; boundary=x"]) {
      const socket = net.connect(port, "127.0.0.1");
      await once(socket, "connect");
      // 250 MB declared, a few bytes sent: the answer must not wait for the rest.
      socket.write(`POST /api/v1/risks HTTP/1.1\r\nHost: x\r\nContent-Type: ${type}\r\nContent-Length: 250000000\r\n\r\n--x\r\n`);
      const [chunk] = await once(socket, "data") as [Buffer];
      assert.match(chunk.toString(), /^HTTP\/1\.1 415 /);
      assert.match(chunk.toString(), /UnsupportedMediaTypeError/);
      socket.destroy();
    }
    // The Media Library takes the largest files, so a caller without an administrator's session is refused before parsing.
    for (const authorization of ["", "Authorization: Bearer x\r\n"]) {
      const socket = net.connect(port, "127.0.0.1");
      await once(socket, "connect");
      socket.write(`POST /upload/files HTTP/1.1\r\nHost: x\r\n${authorization}Content-Type: multipart/form-data; boundary=x\r\nContent-Length: 250000000\r\n\r\n--x\r\n`);
      assert.match(String((await once(socket, "data"))[0]), /^HTTP\/1\.1 401 /);
      socket.destroy();
    }
    assert.equal(reached, 0);
    const media = new FormData(); media.set("files", new Blob(["a"]), "a.txt");
    const admitted = await fetch(`http://127.0.0.1:${port}/upload/files`, { method: "POST", headers: { authorization: "Bearer admin" }, body: media });
    assert.equal(await admitted.text(), "reached");
    const json = await fetch(`http://127.0.0.1:${port}/api/v1/risks`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(await json.text(), "reached");
    const form = new FormData(); form.set("file", new Blob(["a"]), "a.txt");
    const allowed = await fetch(`http://127.0.0.1:${port}/api/v1/risks/${ID}/evidence`, { method: "POST", body: form });
    assert.equal(await allowed.text(), "reached");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
