import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after } from "node:test";

import { MEDIA_LIBRARY_UPLOAD } from "../src/middlewares/multipart-boundary";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";

/*
 * Platform 03-04 (closes R-08-39): one small image goes through the admin Media Library, so `@strapi/upload` runs its
 * image processing on the sharp release this workspace overrides. It uses each route the admin panel uploads to, behind
 * the application's own body middlewares.
 */

type Image = { png: () => Image; toBuffer: () => Promise<Buffer>; metadata: () => Promise<{ format?: string; width?: number; height?: number }> };
// The upload plugin's own copy: sharp is its dependency, not the backend's.
const sharp = createRequire(createRequire(require.resolve("@strapi/strapi")).resolve("@strapi/upload/package.json"))("sharp") as
  (input: Buffer | { create: { width: number; height: number; channels: 3; background: { r: number; g: number; b: number } } }) => Image;

const directory = path.join(tmpdir(), `media-library-${randomUUID()}`);
const runtimePromise = bootLmsEndpointRuntime("media_library", { IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: directory });
after(async () => {
  try { await (await runtimePromise).close(); }
  finally { await rm(directory, { recursive: true, force: true }); }
});

type Stored = { id: number; name: string; hash: string; ext: string; mime: string; width: number; height: number;
  formats: Record<string, { hash: string; ext: string; width: number; height: number }> };

const image = (red: number) => sharp({ create: { width: 900, height: 600, channels: 3, background: { r: red, g: 90, b: 160 } } }).png().toBuffer();

async function adminToken(): Promise<string> {
  const { strapi, request } = await runtimePromise;
  const credentials = { email: "media-library@example.test", password: `Aa1-${randomUUID()}` };
  const role = await strapi.db.query("admin::role").findOne({ where: { code: "strapi-super-admin" } }) as { id: number };
  await strapi.service("admin::user").create({ ...credentials, firstname: "Media", lastname: "Library", isActive: true, roles: [role.id] });
  const response = await request("/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(credentials) });
  assert.equal(response.status, 200, await response.clone().text());
  return ((await response.json()) as { data: { token: string } }).data.token;
}

test("the upload plugin's file routes are the ones the body middlewares let through", async () => {
  const { strapi } = await runtimePromise;
  const { admin } = strapi.plugin("upload").routes as unknown as { admin: { routes: { method: string; path: string; handler: string }[] } };
  const reading = ["admin-upload.upload", "admin-upload.uploadFile", "admin-upload.replaceFile"];
  const routes = admin.routes.filter(({ handler }) => reading.includes(handler));
  assert.equal(routes.length, reading.length, "the admin upload routes changed");
  for (const route of routes) assert.match(`/upload${route.path}`.replace(/\/$/, "").replace(":id", "1"), MEDIA_LIBRARY_UPLOAD);
});

test("an image is stored with its resized formats on every Media Library route, and only for an administrator", async () => {
  const { request } = await runtimePromise;
  const token = await adminToken();
  const send = async (url: string, bytes: Buffer, name: string, authorization?: string) => {
    const form = new FormData();
    form.append("files", new Blob([new Uint8Array(bytes)], { type: "image/png" }), name);
    form.append("fileInfo", JSON.stringify({ name, caption: null, alternativeText: null, folder: null }));
    // A browser declares the length of a form; fetch sends this one whole.
    const encoded = new Response(form);
    return request(url, { method: "POST", body: await encoded.arrayBuffer(),
      headers: { "content-type": encoded.headers.get("content-type")!, ...(authorization ? { authorization } : {}) } });
  };
  const check = async (file: Stored, sent: Buffer) => {
    assert.ok((await readFile(path.join(directory, `${file.hash}${file.ext}`))).length > 0 && sent.length > 0);
    assert.deepEqual([file.mime, file.width, file.height], ["image/png", 900, 600]);
    assert.deepEqual(Object.keys(file.formats).sort(), ["medium", "small", "thumbnail"]);
    for (const format of Object.values(file.formats)) {
      const metadata = await sharp(await readFile(path.join(directory, `${format.hash}${format.ext}`))).metadata();
      assert.deepEqual([metadata.format, metadata.width, metadata.height], ["png", format.width, format.height]);
      assert.ok(format.width < 900);
    }
  };

  assert.equal((await send("/upload/files", await image(1), "refused.png")).status, 401);

  const first = await image(10);
  const single = await send("/upload/files", first, "single.png", `Bearer ${token}`);
  assert.equal(single.status, 201, await single.clone().text());
  const stored = await single.json() as Stored;
  await check(stored, first);

  const second = await image(200);
  const several = await send("/upload", second, "several.png", `Bearer ${token}`);
  assert.equal(several.status, 201, await several.clone().text());
  await check((await several.json() as Stored[])[0], second);

  const third = await image(120);
  const replaced = await send(`/upload/files/${stored.id}/replace`, third, "replaced.png", `Bearer ${token}`);
  assert.equal(replaced.status, 200, await replaced.clone().text());
  await check(await replaced.json() as Stored, third);

  // Two files, each with three formats: the replacement left nothing behind.
  assert.equal((await readdir(directory)).length, 8);
});
