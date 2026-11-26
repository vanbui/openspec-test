import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { openPrivateLocalStream } from "../src/platform/files/private-local-provider";
import { LMS_CLASS_RECORDING_UID, LMS_HOMEWORK_VIDEO_UID } from "../src/lms/model/content";
import {
  createVideoDeleteHandler, createVideoUploadHandler, defaultOpenVideoFile, registerVideoUploadTrigger, videoUploadDedupeKey,
  type VideoJobInput, type VideoUploadDependencies, type VideoUploadPayload,
} from "../src/lms/media/video-upload";
import { VIMEO_API_ORIGIN } from "../src/lms/media/vimeo-upload";

/*
 * Quick task 261119-cxl: the admin save enqueues, the job uploads by tus, the record ends READY. No network: the
 * Vimeo transport is an in-memory tus double, and Strapi is an in-memory double of the parts the module uses.
 */

const TOKEN = "vimeo-test-token-7c1f";
const LINK = "https://us-files.tus.vimeo.com/files/vimeo-video/capability-link-55aa";
const HASH = "lecture_one_a1b2c3d4e5";
const DOC = "a".repeat(24);
const MODULE = "m".repeat(24);
const ENV = { IDAMBOX_APP_LMS_ENABLED: "true" };
const BYTES = Buffer.from(Array.from({ length: 20 }, (_, index) => 65 + index));

type Row = { id: number; documentId: string; [key: string]: unknown };
type Middleware = (context: { uid: string; action: string; params: Record<string, unknown> }, next: () => Promise<unknown>) => Promise<unknown>;
type Request = { method: string; url: string; headers: Record<string, string>; body?: unknown };

export type Harness = Awaited<ReturnType<typeof harness>>;

/** Strapi double: Document Service writes run through the registered middlewares, as in the framework. */
export async function harness(options: { enabled?: boolean; status?: string; providerId?: string | null; file?: boolean; mime?: string } = {}) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "lms-video-upload-"));
  const storage = path.join(directory, "private");
  await mkdir(storage, { recursive: true });
  await writeFile(path.join(storage, `${HASH}.mp4`), BYTES);
  const file = { id: 41, documentId: "f".repeat(24), hash: HASH, ext: ".mp4", mime: options.mime ?? "video/mp4", provider: "local", size: 0.02, name: "Lecture one.mp4" };
  const files = new Map<number, Row>([[41, file], [42, { ...file, id: 42, hash: "lecture_two_ffeeddccbb" }]]);
  const tables = new Map<string, Row[]>([[LMS_CLASS_RECORDING_UID, [{ id: 7, documentId: DOC, title: "Lecture one", description: "Week 1",
    uploadStatus: options.status ?? null, videoProviderId: options.providerId ?? null, videoFile: options.file ? { ...file } : null, module: MODULE }]],
  [LMS_HOMEWORK_VIDEO_UID, []]]);
  const middlewares: Middleware[] = [];
  const logs: string[] = [];
  const events: string[] = [];
  const removed: Row[] = [];
  const jobs: VideoJobInput[] = [];
  const copy = <T>(value: T): T => (value === null || value === undefined ? value : JSON.parse(JSON.stringify(value)) as T);
  const matches = (row: Row, where: Record<string, unknown>) => Object.entries(where).every(([key, value]) => {
    if (value && typeof value === "object") return (row[key] as Row | null)?.id === (value as { id?: unknown }).id;
    return row[key] === value;
  });
  const query = (uid: string) => ({
    findOne: async ({ where }: { where: Record<string, unknown> }) => copy((tables.get(uid) ?? []).find((row) => matches(row, where)) ?? null),
    update: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const row = (tables.get(uid) ?? []).find((candidate) => matches(candidate, where));
      if (!row) return null;
      Object.assign(row, data);
      events.push(`db.update:${Object.keys(data).join(",")}`);
      return copy(row);
    },
  });
  const base = (uid: string, action: string, params: Record<string, unknown>) => {
    const rows = tables.get(uid)!;
    const data = (params.data ?? {}) as Record<string, unknown>;
    const resolve = (value: unknown) => value === null ? null : files.has(value as number) ? { ...files.get(value as number)! } : value;
    if (action === "create") {
      const row: Row = { id: 100 + rows.length, documentId: "b".repeat(24), uploadStatus: null, videoProviderId: null, videoFile: null, ...data };
      if ("videoFile" in data) row.videoFile = resolve(data.videoFile);
      rows.push(row);
      return copy(row);
    }
    const row = rows.find((candidate) => candidate.documentId === params.documentId);
    if (!row) return null;
    if (action === "delete") {
      rows.splice(rows.indexOf(row), 1);
      events.push("documents.delete");
      return { documentId: row.documentId, entries: [copy(row)] };
    }
    for (const [key, value] of Object.entries(data)) row[key] = key === "videoFile" ? resolve(value) : value;
    events.push(`documents.update:${Object.keys(data).join(",")}`);
    return copy(row);
  };
  const run = async (uid: string, action: string, params: Record<string, unknown>) => {
    const context = { uid, action, params };
    let index = 0;
    const next = async (): Promise<unknown> => index < middlewares.length ? middlewares[index++](context, next) : base(uid, action, context.params);
    return next();
  };
  const config: Record<string, unknown> = {
    "lms.videoProvider": { enabled: options.enabled ?? true, accessToken: TOKEN, privacyView: "disable" },
    "plugin::upload": { provider: "local" },
  };
  const strapi = {
    config: { get: (key: string) => config[key] },
    log: { info: (line: string) => logs.push(line), warn: (line: string) => logs.push(line), error: (line: string) => logs.push(line) },
    dirs: { app: { root: directory }, static: { public: path.join(directory, "public") } },
    documents: Object.assign((uid: string) => ({
      create: (params: Record<string, unknown>) => run(uid, "create", params),
      update: (params: Record<string, unknown>) => run(uid, "update", params),
      delete: (params: Record<string, unknown>) => run(uid, "delete", params),
    }), { use: (middleware: Middleware) => { middlewares.push(middleware); } }),
    db: { query, transaction: async (work: (scope: { trx: object }) => Promise<unknown>) => work({ trx: {} }) },
    plugin: () => ({ service: () => ({ remove: async (target: Row) => { removed.push(target); events.push("upload.remove"); } }) }),
  };
  const enqueue = async (input: VideoJobInput) => { jobs.push(copy(input)); events.push(`enqueue:${input.type}`); };
  const vimeo = fakeVimeo(events);
  const deps = (extra: VideoUploadDependencies = {}): VideoUploadDependencies => ({
    transport: vimeo.transport, enqueue, chunkBytes: 8,
    openFile: defaultOpenVideoFile(strapi as never, { IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: storage }),
    ...extra,
  });
  return {
    strapi, tables, files, logs, events, removed, jobs, vimeo, directory, storage, deps, enqueue,
    row: () => tables.get(LMS_CLASS_RECORDING_UID)![0],
    cleanup: () => rm(directory, { recursive: true, force: true }),
  };
}

/** In-memory tus server with Vimeo's API shapes; records every request, accumulating PATCH bytes. */
export function fakeVimeo(events: string[] = []) {
  const requests: Request[] = [];
  const state = { size: 0, bytes: Buffer.alloc(0), created: 0, providerId: "987654321" };
  const overrides: Array<(request: Request) => Response | undefined> = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const transport = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const headers = Object.fromEntries(new Headers(init.headers as ConstructorParameters<typeof Headers>[0]).entries());
    const method = init.method ?? "GET";
    const body = init.body;
    const request: Request = { method, url, headers, body };
    requests.push(request);
    events.push(`vimeo:${method}`);
    for (const override of overrides) {
      const response = override(request);
      if (response) return response;
    }
    if (method === "POST" && url === `${VIMEO_API_ORIGIN}/me/videos?fields=uri,upload.upload_link`) {
      const parsed = JSON.parse(String(body)) as { upload: { size: string } };
      state.size = Number(parsed.upload.size);
      state.created++;
      return json(200, { uri: `/videos/${state.providerId}`, upload: { upload_link: LINK } });
    }
    if (method === "GET" && url === `${VIMEO_API_ORIGIN}/videos/${state.providerId}?fields=upload.status,upload.upload_link`) {
      return json(200, { upload: { status: state.size && state.bytes.length === state.size ? "complete" : "in_progress", upload_link: LINK } });
    }
    if (method === "GET" && url === `${VIMEO_API_ORIGIN}/videos/${state.providerId}?fields=duration,pictures.sizes.link`) {
      return json(200, { duration: 42, pictures: { sizes: [{ link: "https://i.vimeocdn.com/video/1_100x75.jpg" },
        { link: "https://evil.example/thumb.jpg" }, { link: "https://i.vimeocdn.com/video/1_1920x1080.jpg" }] } });
    }
    if (method === "HEAD" && url === LINK) return new Response(null, { status: 200, headers: { "upload-offset": String(state.bytes.length) } });
    if (method === "PATCH" && url === LINK) {
      const offset = Number(headers["upload-offset"]);
      if (offset !== state.bytes.length) return new Response(null, { status: 409 });
      state.bytes = Buffer.concat([state.bytes, Buffer.from(body as Uint8Array)]);
      return new Response(null, { status: 204, headers: { "upload-offset": String(state.bytes.length) } });
    }
    if (method === "DELETE" && url.startsWith(`${VIMEO_API_ORIGIN}/videos/`)) return new Response(null, { status: 204 });
    return json(404, { error: "not found" });
  }) as typeof fetch;
  return { transport, requests, state, overrides };
}

export function jobContext(payload: VideoUploadPayload | { providerId: string }, extra: { attempts?: number; maxAttempts?: number; deadline?: number; type?: string; dedupeKey?: string } = {}) {
  return {
    job: { id: 1, application: "lms", type: extra.type ?? "video-upload", dedupeKey: extra.dedupeKey ?? videoUploadDedupeKey(payload as VideoUploadPayload),
      attempts: extra.attempts ?? 1, maxAttempts: extra.maxAttempts ?? 10, leaseOwner: "owner", generation: 2 } as never,
    signal: new AbortController().signal,
    deadline: extra.deadline ?? Date.now() + 600_000,
  };
}

export async function runUpload(h: Harness, payload: VideoUploadPayload, extra: Parameters<typeof jobContext>[1] = {}, deps: VideoUploadDependencies = {}) {
  const handler = createVideoUploadHandler(h.strapi as never, ENV, h.deps(deps));
  return handler.prepare(payload, 1)(jobContext(payload, extra));
}

export function assertNoSecrets(h: Harness, thrown: unknown[] = []) {
  for (const request of h.vimeo.requests) {
    const authorized = "authorization" in request.headers;
    assert.equal(authorized, request.url.startsWith(`${VIMEO_API_ORIGIN}/`), `authorization only on the API origin: ${request.method}`);
    if (authorized) assert.equal(request.headers.authorization, `Bearer ${TOKEN}`);
  }
  const surfaces = [...h.logs, JSON.stringify(h.jobs), ...thrown.map((error) => String((error as Error)?.message ?? error))];
  for (const surface of surfaces) {
    for (const secret of [TOKEN, LINK, HASH, "capability-link"]) assert.ok(!surface.includes(secret), "no token, upload link or storage key leaks");
  }
}

test("admin save of a new video is PENDING with one deduplicated job and no Vimeo call; the job uploads by tus and ends READY", async () => {
  const h = await harness({ providerId: "111222333", status: "READY" });
  try {
    registerVideoUploadTrigger(h.strapi as never, { enqueue: h.enqueue });
    // The admin attaches file 41 and saves.
    await h.strapi.documents(LMS_CLASS_RECORDING_UID).update({ documentId: DOC, data: { videoFile: 41 } });
    assert.equal(h.row().uploadStatus, "PENDING");
    assert.equal(h.jobs.length, 1);
    assert.deepEqual(h.jobs[0], { application: "lms", type: "video-upload", payloadVersion: 1,
      dedupeKey: `video-upload:class-recording:${DOC}:41`,
      payload: { target: "class-recording", documentId: DOC, fileId: 41, previousProviderId: "111222333", slice: 0, stalls: 0 } });
    assert.equal(h.vimeo.requests.length, 0, "the save makes no Vimeo request");

    // A save that does not change the file enqueues nothing.
    await h.strapi.documents(LMS_CLASS_RECORDING_UID).update({ documentId: DOC, data: { title: "Lecture one (edited)" } });
    assert.equal(h.jobs.length, 1);

    // Slice 0: create the tus upload, UPLOADING, continuation carrying only the Vimeo id.
    await runUpload(h, h.jobs[0].payload as VideoUploadPayload);
    const [create] = h.vimeo.requests;
    assert.equal(create.method, "POST");
    assert.deepEqual(JSON.parse(String(create.body)), { upload: { approach: "tus", size: "20" }, name: "Lecture one (edited)",
      description: "Week 1", privacy: { view: "disable", embed: "private", download: false, add: false, comments: "nobody" } });
    assert.equal(create.headers.accept, "application/vnd.vimeo.*+json;version=3.4");
    assert.equal(h.row().uploadStatus, "UPLOADING");
    assert.equal(h.jobs.length, 2);
    assert.deepEqual(h.jobs[1].payload, { target: "class-recording", documentId: DOC, fileId: 41, previousProviderId: "111222333",
      providerId: "987654321", slice: 1, stalls: 0 });
    assert.equal(h.jobs[1].dedupeKey, `video-upload:class-recording:${DOC}:41:987654321:1`);

    // Slice 1: HEAD, then PATCHes at 0, 8 and 16 move exactly the file's bytes.
    await runUpload(h, h.jobs[1].payload as VideoUploadPayload);
    const tus = h.vimeo.requests.filter((request) => request.url === LINK);
    assert.deepEqual(tus.map((request) => `${request.method}:${request.headers["upload-offset"] ?? ""}`), ["HEAD:", "PATCH:0", "PATCH:8", "PATCH:16"]);
    for (const request of tus) {
      assert.equal(request.headers["tus-resumable"], "1.0.0");
      if (request.method === "PATCH") assert.equal(request.headers["content-type"], "application/offset+octet-stream");
    }
    assert.deepEqual(h.vimeo.state.bytes, BYTES);
    const row = h.row();
    assert.equal(row.uploadStatus, "READY");
    assert.equal(row.videoProviderId, "987654321");
    assert.equal(row.videoThumbnailUrl, "https://i.vimeocdn.com/video/1_1920x1080.jpg");
    assert.equal(row.videoDuration, 42);
    assert.match(String(row.uploadDate), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.equal(row.videoFile, null);
    assert.equal(row.videoEmbedUrl, undefined, "playback never uses embeds");
    assert.equal(h.removed.length, 1);
    assert.equal(h.removed[0].id, 41);
    assert.equal(h.vimeo.state.created, 1, "one Vimeo video");
    assert.ok(h.logs.some((line) => /^lms\.video-upload outcome=created slice=0$/.test(line)));
    assert.ok(h.logs.some((line) => /^lms\.video-upload outcome=ready slice=1$/.test(line)));
    assertNoSecrets(h);
  } finally { await h.cleanup(); }
});

test("a create with a video is PENDING and enqueues slice 0 with no previous provider id", async () => {
  const h = await harness();
  try {
    registerVideoUploadTrigger(h.strapi as never, { enqueue: h.enqueue });
    const created = await h.strapi.documents(LMS_CLASS_RECORDING_UID).create({ data: { title: "New", module: MODULE, videoFile: 42 } }) as Row;
    assert.equal(created.uploadStatus, "PENDING");
    assert.equal(h.jobs.length, 1);
    assert.equal(h.jobs[0].dedupeKey, `video-upload:class-recording:${"b".repeat(24)}:42`);
    assert.equal((h.jobs[0].payload as VideoUploadPayload).previousProviderId, null);
    assert.equal(h.vimeo.requests.length, 0);
  } finally { await h.cleanup(); }
});

test("the upload payload is strict and the handler is ineligible while the provider is disabled", async () => {
  const h = await harness({ enabled: false });
  try {
    const handler = createVideoUploadHandler(h.strapi as never, ENV, h.deps());
    assert.equal(handler.eligible(), false);
    const valid = { target: "class-recording", documentId: DOC, fileId: 41, previousProviderId: null, slice: 0, stalls: 0 };
    assert.throws(() => handler.prepare({ ...valid, uploadLink: LINK }, 1), /^Error: JOB_PAYLOAD_SCHEMA_INVALID$/);
    assert.throws(() => handler.prepare({ ...valid, slice: 1 }, 1), /JOB_PAYLOAD_SCHEMA_INVALID/, "a continuation needs its Vimeo id");
    const enabled = await harness();
    try {
      assert.equal(createVideoUploadHandler(enabled.strapi as never, ENV, enabled.deps()).eligible(), true);
      assert.equal(createVideoUploadHandler(enabled.strapi as never, {}, enabled.deps()).eligible(), false, "LMS off");
    } finally { await enabled.cleanup(); }
  } finally { await h.cleanup(); }
});

test("openPrivateLocalStream reads from an offset, refuses oversize files and refuses keys with a path separator", async () => {
  const h = await harness();
  try {
    const opened = await openPrivateLocalStream(h.storage, { hash: HASH, ext: ".mp4" }, { start: 12, maxBytes: 20 });
    const chunks: Buffer[] = [];
    for await (const chunk of opened.body) chunks.push(chunk as Buffer);
    assert.equal(opened.size, 20);
    assert.deepEqual(Buffer.concat(chunks), BYTES.subarray(12));
    await assert.rejects(openPrivateLocalStream(h.storage, { hash: HASH, ext: ".mp4" }, { start: 0, maxBytes: 19 }),
      (error: Error) => error.message === "STORAGE_READ_FAILED");
    await assert.rejects(openPrivateLocalStream(h.storage, { hash: `../${HASH}`, ext: ".mp4" }, { start: 0, maxBytes: 20 }),
      (error: Error) => error.message === "STORAGE_KEY_INVALID" && !error.message.includes(HASH));
    await assert.rejects(openPrivateLocalStream(h.storage, { hash: HASH, ext: ".mp4" }, { start: 21, maxBytes: 20 }),
      (error: Error) => error.message === "STORAGE_READ_FAILED");
  } finally { await h.cleanup(); }
});

// ---- Task 2: slices, resume, failure, retry, replacement and deletion ----

const PROVIDER = "987654321";
const continuation = (extra: Partial<VideoUploadPayload> = {}): VideoUploadPayload => ({ target: "class-recording", documentId: DOC, fileId: 41,
  previousProviderId: null, providerId: PROVIDER, slice: 1, stalls: 0, ...extra });
/** The upload was created by slice 0: Vimeo knows the size, the record is UPLOADING with its file. */
async function uploading(options: Parameters<typeof harness>[0] = {}) {
  const h = await harness({ status: "UPLOADING", file: true, ...options });
  h.vimeo.state.size = BYTES.length;
  return h;
}
const tusTrace = (h: Harness) => h.vimeo.requests.filter((request) => request.url === LINK)
  .map((request) => `${request.method}:${request.headers["upload-offset"] ?? ""}`);
const deleteJobs = (h: Harness) => h.jobs.filter((job) => job.type === "video-delete").map((job) => job.payload.providerId);

test("a slice stops before a PATCH that could outlive its attempt, and the next slice resumes at Vimeo's offset", async () => {
  const h = await uploading();
  try {
    const starts: number[] = [];
    const base = h.deps().openFile!;
    const openFile: NonNullable<VideoUploadDependencies["openFile"]> = (file, start, signal) => { starts.push(start); return base(file, start, signal); };
    const clock = { t: 1_000_000 };
    const now = () => (clock.t += 1000);
    // Time for exactly one 8-byte chunk: 6 s left at the first check, 3 s at the second (minimum window 5 s).
    await runUpload(h, continuation(), { deadline: 1_007_000 }, { now, openFile });
    assert.deepEqual(tusTrace(h), ["HEAD:", "PATCH:0"]);
    assert.equal(h.row().uploadStatus, "UPLOADING");
    assert.equal(h.jobs.length, 1);
    assert.deepEqual(h.jobs[0].payload, continuation({ slice: 2, stalls: 0 }));
    assert.equal(h.jobs[0].dedupeKey, `video-upload:class-recording:${DOC}:41:${PROVIDER}:2`);
    assert.ok(h.logs.includes("lms.video-upload outcome=continued slice=1"));

    await runUpload(h, h.jobs[0].payload as VideoUploadPayload, {}, { openFile });
    assert.deepEqual(tusTrace(h), ["HEAD:", "PATCH:0", "HEAD:", "PATCH:8", "PATCH:16"]);
    assert.deepEqual(starts, [0, 8], "the stream is opened at the HEAD offset");
    assert.deepEqual(h.vimeo.state.bytes, BYTES);
    assert.equal(h.row().uploadStatus, "READY");
    assert.equal(h.vimeo.state.created, 0, "no slice creates a second video");
    assertNoSecrets(h);
  } finally { await h.cleanup(); }
});

test("three slices with no progress, then a fourth, end FAILED with VIMEO_UPLOAD_STALLED and the file kept", async () => {
  const h = await uploading();
  try {
    let payload = continuation();
    for (let slice = 1; slice <= 4; slice++) {
      await runUpload(h, payload, { deadline: Date.now() + 1000 });
      if (slice < 4) {
        const next = h.jobs[h.jobs.length - 1].payload as VideoUploadPayload;
        assert.equal(next.stalls, slice);
        payload = next;
      }
    }
    assert.equal(h.vimeo.requests.filter((request) => request.method === "PATCH").length, 0);
    const row = h.row();
    assert.equal(row.uploadStatus, "FAILED");
    assert.equal((row.videoFile as Row).id, 41, "the file is retained for a retry");
    assert.ok(h.logs.includes("lms.video-upload outcome=failed slice=4 code=VIMEO_UPLOAD_STALLED"));
    assert.deepEqual(deleteJobs(h), [PROVIDER], "the partial video is deleted");
  } finally { await h.cleanup(); }
});

test("a PATCH conflict is followed by one re-HEAD and the upload continues from the reported offset", async () => {
  const h = await uploading();
  try {
    let conflicted = false;
    h.vimeo.overrides.push((request) => {
      if (request.method !== "PATCH" || conflicted) return undefined;
      conflicted = true;
      // Vimeo kept the bytes but the acknowledgement was lost.
      h.vimeo.state.bytes = Buffer.concat([h.vimeo.state.bytes, Buffer.from(request.body as Uint8Array)]);
      return new Response(null, { status: 409 });
    });
    await runUpload(h, continuation());
    assert.deepEqual(tusTrace(h), ["HEAD:", "PATCH:0", "HEAD:", "PATCH:8", "PATCH:16"]);
    assert.deepEqual(h.vimeo.state.bytes, BYTES);
    assert.equal(h.row().uploadStatus, "READY");

    // A second conflict in the same slice is transient.
    const again = await uploading();
    try {
      again.vimeo.overrides.push((request) => request.method === "PATCH" ? new Response(null, { status: 409 }) : undefined);
      await assert.rejects(runUpload(again, continuation()), (error: Error) => error.message === "VIMEO_OFFSET_CONFLICT");
      assert.equal(again.row().uploadStatus, "UPLOADING");
    } finally { await again.cleanup(); }
  } finally { await h.cleanup(); }
});

test("a permanent Vimeo refusal ends FAILED at once with the file and earlier video id unchanged, and is not retried", async () => {
  const h = await harness({ status: "PENDING", file: true, providerId: "111222333" });
  try {
    h.vimeo.overrides.push((request) => request.method === "POST" ? new Response("{\"error\":\"secret detail\"}", { status: 401 }) : undefined);
    await runUpload(h, { target: "class-recording", documentId: DOC, fileId: 41, previousProviderId: "111222333", slice: 0, stalls: 0 });
    const row = h.row();
    assert.equal(row.uploadStatus, "FAILED");
    assert.equal((row.videoFile as Row).id, 41);
    assert.equal(row.videoProviderId, "111222333");
    assert.equal(h.jobs.length, 0, "no continuation, no delete of the still-current video");
    assert.ok(h.logs.includes("lms.video-upload outcome=failed slice=0 code=VIMEO_REJECTED"));
    assert.ok(!h.logs.some((line) => line.includes("secret detail")));

    // A non-video file is refused permanently before any Vimeo call.
    const pdf = await harness({ status: "PENDING", file: true, mime: "application/pdf" });
    try {
      await runUpload(pdf, { target: "class-recording", documentId: DOC, fileId: 41, previousProviderId: null, slice: 0, stalls: 0 });
      assert.equal(pdf.row().uploadStatus, "FAILED");
      assert.equal(pdf.vimeo.requests.length, 0);
    } finally { await pdf.cleanup(); }
  } finally { await h.cleanup(); }
});

test("a transient failure throws and stays UPLOADING; on the final attempt it ends FAILED and deletes the partial video", async () => {
  const h = await uploading();
  try {
    h.vimeo.overrides.push((request) => request.method === "GET" ? new Response("unavailable", { status: 503 }) : undefined);
    const thrown: unknown[] = [];
    await assert.rejects(runUpload(h, continuation(), { attempts: 3, maxAttempts: 10 }), (error: Error) => { thrown.push(error); return error.message === "VIMEO_FAILED"; });
    assert.equal(h.row().uploadStatus, "UPLOADING");
    assert.equal(h.jobs.length, 0);
    assert.ok(h.logs.includes("lms.video-upload outcome=retry slice=1 code=VIMEO_FAILED"));

    await assert.rejects(runUpload(h, continuation(), { attempts: 10, maxAttempts: 10 }), (error: Error) => { thrown.push(error); return error.message === "VIMEO_FAILED"; });
    assert.equal(h.row().uploadStatus, "FAILED");
    assert.equal((h.row().videoFile as Row).id, 41);
    assert.deepEqual(deleteJobs(h), [PROVIDER]);
    assertNoSecrets(h, thrown);
  } finally { await h.cleanup(); }
});

test("setting a FAILED upload back to PENDING with the same file enqueues a fresh retry; a PENDING save does not", async () => {
  const h = await harness({ status: "FAILED", file: true, providerId: "111222333" });
  try {
    registerVideoUploadTrigger(h.strapi as never, { enqueue: h.enqueue });
    await h.strapi.documents(LMS_CLASS_RECORDING_UID).update({ documentId: DOC, data: { uploadStatus: "PENDING" } });
    assert.equal(h.jobs.length, 1);
    assert.match(h.jobs[0].dedupeKey, new RegExp(`^video-upload:class-recording:${DOC}:41:retry:[a-f0-9]{16}$`));
    const payload = h.jobs[0].payload as VideoUploadPayload;
    assert.equal(payload.previousProviderId, "111222333");
    assert.equal(h.jobs[0].dedupeKey, videoUploadDedupeKey(payload));
    await h.strapi.documents(LMS_CLASS_RECORDING_UID).update({ documentId: DOC, data: { title: "Renamed" } });
    await h.strapi.documents(LMS_CLASS_RECORDING_UID).update({ documentId: DOC, data: { uploadStatus: "PENDING" } });
    assert.equal(h.jobs.length, 1);
    assert.equal(h.vimeo.requests.length, 0);
  } finally { await h.cleanup(); }
});

test("a job whose file was replaced or removed writes nothing and deletes its partial video", async () => {
  for (const change of ["replaced", "removed"] as const) {
    const h = await uploading();
    try {
      h.row().videoFile = change === "replaced" ? { ...h.files.get(42)! } : null;
      const before = JSON.stringify(h.row());
      await runUpload(h, continuation());
      assert.equal(JSON.stringify(h.row()), before, `${change}: the record is not written`);
      assert.deepEqual(deleteJobs(h), [PROVIDER]);
      assert.equal(h.vimeo.requests.length, 0);
      assert.ok(h.logs.includes("lms.video-upload outcome=stale slice=1"));
    } finally { await h.cleanup(); }
  }
});

test("a replaced video is deleted in the READY write's transaction, after the write and never earlier", async () => {
  const h = await uploading({ providerId: "111222333" });
  try {
    const transactions: string[] = [];
    const transaction = h.strapi.db.transaction;
    h.strapi.db.transaction = async (work) => { transactions.push("begin"); h.events.push("tx:begin"); const result = await transaction(work); h.events.push("tx:end"); return result; };
    const slice1 = continuation({ previousProviderId: "111222333" });
    assert.deepEqual(deleteJobs(h), []);
    await runUpload(h, slice1);
    assert.equal(h.row().uploadStatus, "READY");
    assert.deepEqual(deleteJobs(h), ["111222333"]);
    const ready = h.events.findIndex((event) => event.startsWith("documents.update:videoProviderId"));
    const removal = h.events.indexOf("enqueue:video-delete");
    const begin = h.events.lastIndexOf("tx:begin", ready);
    const end = h.events.indexOf("tx:end", ready);
    assert.ok(begin >= 0 && begin < ready && ready < removal && removal < end, h.events.join(" "));
    assert.ok(h.events.indexOf("upload.remove") > end, "the staging file is removed after the commit");
  } finally { await h.cleanup(); }
});

test("deleting a record schedules deletion of its Vimeo video, and never blocks the delete when no registry exists", async () => {
  const h = await harness({ status: "READY", providerId: "111222333" });
  try {
    registerVideoUploadTrigger(h.strapi as never, { enqueue: h.enqueue });
    await h.strapi.documents(LMS_CLASS_RECORDING_UID).delete({ documentId: DOC });
    assert.deepEqual(h.jobs, [{ application: "lms", type: "video-delete", payloadVersion: 1, dedupeKey: "video-delete:111222333",
      payload: { providerId: "111222333" } }]);
  } finally { await h.cleanup(); }
  const bare = await harness({ status: "READY", providerId: "111222333" });
  try {
    registerVideoUploadTrigger(bare.strapi as never);
    await bare.strapi.documents(LMS_CLASS_RECORDING_UID).delete({ documentId: DOC });
    assert.equal(bare.tables.get(LMS_CLASS_RECORDING_UID)!.length, 0, "the delete proceeds");
    assert.deepEqual(bare.logs, ["lms.video-delete was not scheduled: LMS_VIDEO_DELETE_UNAVAILABLE"]);
  } finally { await bare.cleanup(); }
});

test("a save that attaches a video fails closed when no job registry exists", async () => {
  const h = await harness();
  try {
    registerVideoUploadTrigger(h.strapi as never);
    await assert.rejects(h.strapi.documents(LMS_CLASS_RECORDING_UID).update({ documentId: DOC, data: { videoFile: 41 } }),
      (error: Error & { code?: string }) => error.code === "LMS_VIDEO_UPLOAD_UNAVAILABLE");
  } finally { await h.cleanup(); }
});

test("the delete handler completes on 204 or 404, skips referenced ids, retries 5xx and records a refusal", async () => {
  const run = async (h: Harness, providerId: string) => createVideoDeleteHandler(h.strapi as never, ENV, { transport: h.vimeo.transport })
    .prepare({ providerId }, 1)(jobContext({ providerId }, { type: "video-delete", dedupeKey: `video-delete:${providerId}` }));
  const h = await harness({ status: "READY", providerId: "111222333" });
  try {
    await run(h, "555");
    assert.deepEqual(h.vimeo.requests.map((request) => `${request.method} ${request.url}`), [`DELETE ${VIMEO_API_ORIGIN}/videos/555`]);
    assert.equal(h.vimeo.requests[0].headers.authorization, `Bearer ${TOKEN}`);
    h.vimeo.overrides.push((request) => request.url.endsWith("/556") ? new Response(null, { status: 404 }) : undefined);
    await run(h, "556");
    await run(h, "111222333");
    assert.equal(h.vimeo.requests.length, 2, "an id still referenced by a record is never deleted");
    h.vimeo.overrides.push((request) => request.url.endsWith("/557") ? new Response(null, { status: 502 }) : undefined);
    await assert.rejects(run(h, "557"), (error: Error) => error.message === "VIMEO_FAILED");
    h.vimeo.overrides.push((request) => request.url.endsWith("/558") ? new Response(null, { status: 401 }) : undefined);
    await run(h, "558");
    assert.deepEqual(h.logs, ["lms.video-delete outcome=deleted", "lms.video-delete outcome=missing", "lms.video-delete outcome=referenced",
      "lms.video-delete outcome=retry code=VIMEO_FAILED", "lms.video-delete outcome=refused code=VIMEO_REJECTED"]);
    assert.throws(() => createVideoDeleteHandler(h.strapi as never, ENV).prepare({ providerId: "x" }, 1), /JOB_PAYLOAD_SCHEMA_INVALID/);
  } finally { await h.cleanup(); }
});

test("the default source streams an S3 Media Library video through the upload provider's signed URL with a range", async () => {
  const requests: { url: string; range?: string; redirect?: string }[] = [];
  const signedFor: unknown[] = [];
  const strapi = {
    config: { get: (key: string) => key === "plugin::upload" ? { provider: "aws-s3" } : undefined },
    dirs: { app: { root: os.tmpdir() }, static: { public: path.join(os.tmpdir(), "public") } },
    plugin: () => ({ provider: { getSignedUrl: async (file: unknown) => { signedFor.push(file); return { url: "https://bucket.s3.example/key?X-Amz-Signature=abc" }; } } }),
  };
  const http = (async (url: URL, init: { headers: Record<string, string>; redirect: string }) => {
    requests.push({ url: String(url), range: init.headers.range, redirect: init.redirect });
    return new Response(BYTES.subarray(8), { status: 206, headers: { "content-range": "bytes 8-19/20" } });
  }) as unknown as typeof fetch;
  const env = { IDAMBOX_PRIVATE_STORAGE: "s3", IDAMBOX_PRIVATE_S3_BUCKET: "bucket", IDAMBOX_PRIVATE_S3_KMS_KEY_ID: "kms-key" };
  const open = defaultOpenVideoFile(strapi as never, env, http);
  const file = { id: 41, hash: HASH, ext: ".mp4", mime: "video/mp4", provider: "aws-s3" };
  const source = await open(file, 8, new AbortController().signal);
  const chunks: Buffer[] = [];
  for await (const chunk of source.body) chunks.push(Buffer.from(chunk));
  assert.equal(source.size, 20);
  assert.deepEqual(Buffer.concat(chunks), BYTES.subarray(8));
  assert.deepEqual(requests, [{ url: "https://bucket.s3.example/key?X-Amz-Signature=abc", range: "bytes=8-", redirect: "error" }]);
  assert.equal((signedFor[0] as { id: number }).id, 41);
  await assert.rejects(open({ ...file, provider: "local" }, 0, new AbortController().signal),
    (error: Error & { permanent?: boolean }) => error.message === "LMS_VIDEO_PROVIDER_MISMATCH" && error.permanent === true);
  const misconfigured = defaultOpenVideoFile(strapi as never, { IDAMBOX_PRIVATE_STORAGE: "local" }, http);
  await assert.rejects(misconfigured(file, 0, new AbortController().signal),
    (error: Error & { permanent?: boolean }) => error.message === "LMS_VIDEO_SOURCE_UNAVAILABLE" && error.permanent === false);
});

test("a slow chunk widens the window: no PATCH starts with less than 1.5 times the previous chunk's duration left", async () => {
  const h = await uploading();
  try {
    // check at 0 (9.5 s left), PATCH from 0 to 4 s, check at 4 s: 5.5 s left is above the 5 s floor but below 6 s.
    const times = [1_000_000, 1_000_000, 1_004_000, 1_004_000];
    const now = () => times.length ? times.shift()! : 1_004_000;
    await runUpload(h, continuation(), { deadline: 1_009_500 }, { now });
    assert.deepEqual(tusTrace(h), ["HEAD:", "PATCH:0"]);
    assert.deepEqual(h.jobs.map((job) => job.payload.slice), [2]);
  } finally { await h.cleanup(); }
});
