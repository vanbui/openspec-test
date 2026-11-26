import { randomBytes } from "node:crypto";
import path from "node:path";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { z } from "zod";
import { isApplicationEnabled } from "../../platform/application-config";
import { PRIVATE_DEFAULT_LOCAL_DIR, readPrivateStorageConfig } from "../../platform/files/config";
import { openPrivateLocalStream } from "../../platform/files/private-local-provider";
import { openSignedRangeStream } from "../../platform/files/send-stored-file";
import { readJobRunnerConfig } from "../../platform/jobs/config";
import { productionJobsFor } from "../../platform/jobs/production-registry";
import { defineJobHandler, type JobHandlerContext, type RegisteredJobHandler } from "../../platform/jobs/registry";
import { createJobRunner } from "../../platform/jobs/runner";
import { LMS_CLASS_RECORDING_UID, LMS_HOMEWORK_VIDEO_UID } from "../model/content";
import { LmsDomainError } from "../model/rules";
import { createVimeoUploadClient, VIDEO_UPLOAD_CHUNK_BYTES, VIDEO_UPLOAD_MAX_BYTES, videoUploadConfigured, VimeoUploadError,
  type VideoUploadConfiguration } from "./vimeo-upload";

/**
 * Vimeo upload for LMS Class Recordings and Homework Videos (quick task 261119-cxl, D-01 to D-04).
 *
 * Save (admin, Document Service): a new `videoFile`, or FAILED set back to PENDING with the same file, sets the record
 * PENDING and enqueues one lms/video-upload job in the save's transaction. The save makes no Vimeo request and reads no
 * stored bytes. Deleting a record enqueues lms/video-delete for its Vimeo id.
 * Job: slice 0 creates the tus upload and persists the Vimeo id only in the continuation payload (never the upload
 * link). Slice 1 and later resume from the offset Vimeo reports and stream the stored file in chunks until the attempt
 * runs short of time, then hand over to the next slice. The last slice finalizes READY, clears the staging file and,
 * in the same transaction, enqueues deletion of the replaced video. Failures end FAILED with the file kept.
 * No token, upload link, storage key or file name is ever logged, stored in a payload or returned in an error.
 */
export const VIDEO_UPLOAD_JOB = Object.freeze({ application: "lms", type: "video-upload", payloadVersion: 1 } as const);
export const VIDEO_DELETE_JOB = Object.freeze({ application: "lms", type: "video-delete", payloadVersion: 1 } as const);
export const VIDEO_UPLOAD_ATTEMPT_MS = 300_000;
export const VIDEO_UPLOAD_MAX_STALLS = 3;
const MIN_PATCH_WINDOW_MS = 5_000;
export const VIDEO_TARGETS = Object.freeze({
  "class-recording": LMS_CLASS_RECORDING_UID,
  "homework-video": LMS_HOMEWORK_VIDEO_UID,
} as const);
export type VideoTarget = keyof typeof VIDEO_TARGETS;

const PROVIDER_ID = /^[0-9]{1,20}$/;
const providerIdSchema = z.string().regex(PROVIDER_ID);
export const videoUploadPayloadSchema = z.strictObject({
  target: z.enum(["class-recording", "homework-video"]),
  documentId: z.string().regex(/^[a-z0-9]{24}$/),
  fileId: z.number().int().min(1).max(2_147_483_647),
  previousProviderId: providerIdSchema.nullable(),
  providerId: providerIdSchema.optional(),
  slice: z.number().int().min(0).max(10_000),
  stalls: z.number().int().min(0).max(VIDEO_UPLOAD_MAX_STALLS),
  retry: z.string().regex(/^[a-f0-9]{16}$/).optional(),
}).refine((payload) => payload.slice === 0 || payload.providerId !== undefined);
export type VideoUploadPayload = z.infer<typeof videoUploadPayloadSchema>;
export const videoDeletePayloadSchema = z.strictObject({ providerId: providerIdSchema });
export type VideoDeletePayload = z.infer<typeof videoDeletePayloadSchema>;

/** Handler schemas: refuse with the platform's safe code, never echoing payload values. */
function strictParser<T>(schema: z.ZodType<T>) {
  return Object.freeze({
    parse(value: unknown): T {
      const parsed = schema.safeParse(value);
      if (!parsed.success) throw new Error("JOB_PAYLOAD_SCHEMA_INVALID");
      return Object.freeze(parsed.data);
    },
  });
}
export const videoUploadPayloadParser = strictParser(videoUploadPayloadSchema);
export const videoDeletePayloadParser = strictParser(videoDeletePayloadSchema);

/** D-01: slice 0 is deduplicated by content type, documentId and file id; a retry and each continuation are distinct. */
export function videoUploadDedupeKey(payload: Pick<VideoUploadPayload, "target" | "documentId" | "fileId" | "providerId" | "slice" | "retry">): string {
  const base = `video-upload:${payload.target}:${payload.documentId}:${payload.fileId}`;
  if (payload.slice === 0) return payload.retry ? `${base}:retry:${payload.retry}` : base;
  return `${base}:${payload.providerId}:${payload.slice}`;
}
export const videoDeleteDedupeKey = (payload: VideoDeletePayload): string => `video-delete:${payload.providerId}`;

export type VideoJobInput = { application: "lms"; type: string; payloadVersion: 1; dedupeKey: string; payload: Record<string, unknown> };
export type VideoJobEnqueue = (input: VideoJobInput, trx?: Knex.Transaction) => Promise<unknown>;

export const uploadJob = (payload: VideoUploadPayload): VideoJobInput => ({ ...VIDEO_UPLOAD_JOB,
  dedupeKey: videoUploadDedupeKey(payload), payload: { ...payload } });
export const deleteJob = (providerId: string): VideoJobInput => ({ ...VIDEO_DELETE_JOB,
  dedupeKey: videoDeleteDedupeKey({ providerId }), payload: { providerId } });

const UNAVAILABLE = "LMS_VIDEO_UPLOAD_UNAVAILABLE";

/** Through this instance's production registry, in the caller's transaction; unavailable refuses the write. */
export function defaultVideoJobEnqueue(strapi: Core.Strapi): VideoJobEnqueue {
  return async (input, trx) => {
    const jobs = productionJobsFor(strapi);
    let runner: ReturnType<typeof createJobRunner>;
    try {
      if (!jobs) throw new Error();
      runner = createJobRunner(strapi, readJobRunnerConfig(), jobs.registry);
    } catch {
      throw new LmsDomainError(UNAVAILABLE, "Video upload is unavailable.");
    }
    await runner.enqueue(input, trx);
  };
}

type FileRow = { id: number; hash: string; ext?: string | null; mime?: string | null; provider?: string | null; size?: number | null; [key: string]: unknown };
type VideoRow = { id: number; documentId: string; title?: string | null; description?: string | null; uploadStatus?: string | null;
  videoProviderId?: string | null; videoFile?: FileRow | null };

const targetFor = (uid: string): VideoTarget | undefined =>
  (Object.keys(VIDEO_TARGETS) as VideoTarget[]).find((target) => VIDEO_TARGETS[target] === uid);
const validProviderId = (value: unknown): string | null => typeof value === "string" && PROVIDER_ID.test(value) ? value : null;
const fileIdOf = (row: VideoRow | null | undefined): number | null => {
  const id = row?.videoFile?.id;
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;
};

async function readVideoRow(strapi: Core.Strapi, target: VideoTarget, documentId: string): Promise<VideoRow | null> {
  return await strapi.db.query(VIDEO_TARGETS[target] as UID.ContentType).findOne({
    where: { documentId }, populate: { videoFile: true },
  }) as VideoRow | null;
}

const warn = (strapi: Core.Strapi, line: string) => { try { strapi.log.warn(line); } catch { /* logging never changes the answer */ } };

/**
 * D-01: the save trigger. Registered right after the LMS model rules, so their middleware wraps it and turns an
 * LmsDomainError into the framework's ValidationError (the document middleware manager runs in registration order).
 */
export function registerVideoUploadTrigger(strapi: Core.Strapi, deps: { enqueue?: VideoJobEnqueue } = {}): void {
  const enqueue = deps.enqueue ?? defaultVideoJobEnqueue(strapi);
  strapi.documents.use(async (context, next) => {
    const target = targetFor(context.uid);
    if (!target || (context.action !== "create" && context.action !== "update" && context.action !== "delete")) return next();
    return strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      const params = context.params as { documentId?: unknown };
      const before = context.action !== "create" && typeof params.documentId === "string"
        ? await readVideoRow(strapi, target, params.documentId) : null;
      const result = await next();

      if (context.action === "delete") {
        const providerId = validProviderId(before?.videoProviderId);
        if (!providerId) return result;
        // Best-effort: a missing registry never blocks a delete; the handler skips ids still referenced.
        try { await enqueue(deleteJob(providerId), trx); }
        catch (error) {
          if (!(error instanceof LmsDomainError) || error.code !== UNAVAILABLE) throw error;
          warn(strapi, "lms.video-delete was not scheduled: LMS_VIDEO_DELETE_UNAVAILABLE");
        }
        return result;
      }

      const documentId = (result as { documentId?: unknown } | null)?.documentId;
      if (typeof documentId !== "string" || !/^[a-z0-9]{24}$/.test(documentId)) return result;
      const after = await readVideoRow(strapi, target, documentId);
      const fileId = fileIdOf(after);
      if (!after || fileId === null) return result;
      const replaced = fileId !== fileIdOf(before);
      // The admin retries a FAILED upload by setting PENDING and saving with the same file.
      const retried = !replaced && before?.uploadStatus === "FAILED" && after.uploadStatus === "PENDING";
      if (!replaced && !retried) return result;
      if (replaced) await strapi.db.query(VIDEO_TARGETS[target] as UID.ContentType).update({ where: { id: after.id }, data: { uploadStatus: "PENDING" } });
      await enqueue(uploadJob({ target, documentId, fileId, previousProviderId: validProviderId(before?.videoProviderId),
        slice: 0, stalls: 0, ...(retried ? { retry: randomBytes(8).toString("hex") } : {}) }), trx);
      if (result && typeof result === "object" && "uploadStatus" in result) (result as { uploadStatus: unknown }).uploadStatus = "PENDING";
      return result;
    });
  });
}

/** A stored source opened at `start`: its total size, a lazily consumed body, and a cancel that releases it. */
export type VideoSource = { size: number; body: AsyncIterable<Uint8Array>; cancel: () => void };
export type OpenVideoFile = (file: FileRow, start: number, signal: AbortSignal) => Promise<VideoSource>;

/** A closed failure code; `permanent` failures end FAILED at once, others are retried by the runner. */
export class VideoUploadFailure extends Error {
  constructor(readonly code: string, readonly permanent: boolean) {
    super(code);
    this.name = "VideoUploadFailure";
  }
}

/**
 * The Media Library's own configured provider: local files stream from the private directory; S3 objects stream
 * through the upload provider's signed URL (its own root, not the `lms/` namespace signer). Anything else is transient.
 */
export function defaultOpenVideoFile(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  http: typeof fetch = globalThis.fetch): OpenVideoFile {
  return async (file, start, signal) => {
    const upload = (strapi.config.get("plugin::upload") ?? {}) as { provider?: string };
    const providerName = (upload.provider || "local").toLowerCase();
    const appRoot = strapi.dirs.app.root;
    let storage: ReturnType<typeof readPrivateStorageConfig>;
    try {
      storage = readPrivateStorageConfig(environment, { appRoot, publicDirectory: strapi.dirs.static?.public ?? path.resolve(appRoot, "public") });
    } catch { throw new VideoUploadFailure("LMS_VIDEO_SOURCE_UNAVAILABLE", false); }
    if (providerName === "local" && storage?.kind !== "s3") {
      if (file.provider !== "local") throw new VideoUploadFailure("LMS_VIDEO_PROVIDER_MISMATCH", true);
      const directory = storage?.kind === "local" ? storage.directory : path.resolve(appRoot, PRIVATE_DEFAULT_LOCAL_DIR);
      const opened = await openPrivateLocalStream(directory, { hash: file.hash, ext: file.ext }, { start, maxBytes: VIDEO_UPLOAD_MAX_BYTES });
      return { size: opened.size, body: opened.body, cancel: () => { opened.body.destroy(); } };
    }
    if (providerName === "aws-s3" && storage?.kind === "s3") {
      if (file.provider !== "aws-s3") throw new VideoUploadFailure("LMS_VIDEO_PROVIDER_MISMATCH", true);
      const provider = (strapi.plugin("upload") as unknown as { provider?: { getSignedUrl?: (file: FileRow) => Promise<{ url?: unknown }> } }).provider;
      if (typeof provider?.getSignedUrl !== "function") throw new VideoUploadFailure("LMS_VIDEO_SOURCE_UNAVAILABLE", false);
      let signed: { url?: unknown } | undefined;
      try { signed = await provider.getSignedUrl(file); } catch { throw new VideoUploadFailure("LMS_VIDEO_SOURCE_UNAVAILABLE", false); }
      return openSignedRangeStream({ url: signed?.url, start, maxBytes: VIDEO_UPLOAD_MAX_BYTES, http: (url, init) => http(url, init), signal });
    }
    throw new VideoUploadFailure("LMS_VIDEO_SOURCE_UNAVAILABLE", false);
  };
}

/** Fill fixed-size chunks from a lazily consumed body; the last chunk may be shorter. */
async function* fixedChunks(body: AsyncIterable<Uint8Array>, size: number): AsyncGenerator<Buffer> {
  let pending: Buffer[] = [];
  let length = 0;
  for await (const piece of body) {
    let rest = Buffer.from(piece.buffer, piece.byteOffset, piece.byteLength);
    while (rest.length) {
      const take = Math.min(size - length, rest.length);
      pending.push(rest.subarray(0, take));
      length += take;
      rest = rest.subarray(take);
      if (length === size) {
        yield Buffer.concat(pending, length);
        pending = [];
        length = 0;
      }
    }
  }
  if (length) yield Buffer.concat(pending, length);
}

export type VideoUploadDependencies = {
  transport?: typeof fetch;
  openFile?: OpenVideoFile;
  enqueue?: VideoJobEnqueue;
  chunkBytes?: number;
  now?: () => number;
};

const readVideoConfig = (strapi: Core.Strapi): VideoUploadConfiguration | undefined => {
  try { return strapi.config.get<VideoUploadConfiguration | undefined>("lms.videoProvider"); } catch { return undefined; }
};
const CODE = /^[A-Z][A-Z0-9_]{2,63}$/;
const failureCode = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && CODE.test(code) ? code
    : error instanceof Error && CODE.test(error.message) ? error.message : "LMS_VIDEO_UPLOAD_FAULT";
};
const PERMANENT_STORAGE = new Set(["STORAGE_FILE_MISSING", "STORAGE_KEY_INVALID"]);
const isPermanent = (error: unknown): boolean => (error instanceof VideoUploadFailure || error instanceof VimeoUploadError) ? error.permanent
  : (error as { name?: unknown } | null)?.name === "PrivateStorageError" && PERMANENT_STORAGE.has(failureCode(error));
/** Only closed codes leave a handler. */
const sanitized = (error: unknown): Error => error instanceof VideoUploadFailure || error instanceof VimeoUploadError
  || (error as { name?: unknown } | null)?.name === "PrivateStorageError" ? error as Error : new Error(failureCode(error));

export function createVideoUploadHandler(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  deps: VideoUploadDependencies = {}): RegisteredJobHandler {
  const config = readVideoConfig(strapi);
  const configured = videoUploadConfigured(config);
  const client = createVimeoUploadClient(config, deps.transport);
  const enqueue = deps.enqueue ?? defaultVideoJobEnqueue(strapi);
  const openFile = deps.openFile ?? defaultOpenVideoFile(strapi);
  const chunkBytes = deps.chunkBytes ?? VIDEO_UPLOAD_CHUNK_BYTES;
  const now = deps.now ?? Date.now;
  const log = (outcome: string, slice: number, code?: string) => {
    try { strapi.log.info(`lms.video-upload outcome=${outcome} slice=${slice}${code ? ` code=${code}` : ""}`); } catch { /* never changes the outcome */ }
  };

  return defineJobHandler<VideoUploadPayload>({
    ...VIDEO_UPLOAD_JOB,
    attemptMs: VIDEO_UPLOAD_ATTEMPT_MS,
    schema: videoUploadPayloadParser,
    eligible: () => isApplicationEnabled("lms", environment) && configured,
    handle: async (payload: VideoUploadPayload, context: JobHandlerContext) => {
      const { job, signal, deadline } = context;
      if (job.application !== VIDEO_UPLOAD_JOB.application || job.type !== VIDEO_UPLOAD_JOB.type
        || job.dedupeKey !== videoUploadDedupeKey(payload)) throw new Error("LMS_VIDEO_UPLOAD_JOB_MISMATCH");
      const uid = VIDEO_TARGETS[payload.target] as UID.ContentType;
      const finalAttempt = job.attempts >= job.maxAttempts;
      /** Still this job's work: the same file, and not yet READY or FAILED. */
      const current = (row: VideoRow | null): row is VideoRow & { videoFile: FileRow } => row !== null
        && fileIdOf(row) === payload.fileId && (row.uploadStatus === "PENDING" || row.uploadStatus === "UPLOADING");
      let outcome = "failed";
      let code: string | undefined;
      try {
        outcome = await attempt();
      } catch (error) {
        code = failureCode(error);
        const permanent = isPermanent(error);
        if (permanent || finalAttempt) await markFailed();
        if (permanent) return;
        outcome = finalAttempt ? "failed" : "retry";
        throw sanitized(error);
      } finally {
        log(outcome, payload.slice, code);
      }

      async function attempt(): Promise<string> {
        const row = await readVideoRow(strapi, payload.target, payload.documentId);
        // Replaced, removed or settled while this job waited: never write, and abandon this job's partial video.
        if (!current(row)) {
          if (payload.providerId) await enqueue(deleteJob(payload.providerId));
          return "stale";
        }
        const file = row.videoFile;
        if (typeof file.mime !== "string" || !file.mime.toLowerCase().startsWith("video/")) throw new VideoUploadFailure("LMS_VIDEO_FILE_INVALID", true);
        if (typeof file.size === "number" && file.size * 1000 > VIDEO_UPLOAD_MAX_BYTES + 10_000) throw new VideoUploadFailure("LMS_VIDEO_SIZE_INVALID", true);
        if (payload.slice === 0) return createUpload(row, file);
        return transfer(file, payload.providerId!);
      }

      async function createUpload(row: VideoRow, file: FileRow): Promise<string> {
        const probe = await openFile(file, 0, signal);
        probe.cancel();
        if (!Number.isSafeInteger(probe.size) || probe.size < 1 || probe.size > VIDEO_UPLOAD_MAX_BYTES) {
          throw new VideoUploadFailure("LMS_VIDEO_SIZE_INVALID", true);
        }
        const created = await client.create({ name: row.title ?? "", size: probe.size, description: row.description }, signal);
        let result = "stale";
        await strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
          const fresh = await readVideoRow(strapi, payload.target, payload.documentId);
          if (!current(fresh)) { await enqueue(deleteJob(created.providerId), trx); return; }
          await strapi.documents(uid).update({ documentId: payload.documentId, data: { uploadStatus: "UPLOADING" } as never });
          // The Vimeo id is in the continuation payload before any byte moves; a retry never creates a second video.
          await enqueue(uploadJob({ ...payload, providerId: created.providerId, slice: 1, stalls: 0 }), trx);
          result = "created";
        });
        return result;
      }

      async function transfer(file: FileRow, providerId: string): Promise<string> {
        const state = await client.uploadState(providerId, signal);
        if (state.status === "complete") return finalize(providerId);
        if (state.status === "error") throw new VideoUploadFailure("VIMEO_UPLOAD_FAILED", true);
        if (!state.uploadLink) throw new VideoUploadFailure("VIMEO_RESPONSE_INVALID", false);
        const link = state.uploadLink;
        const startOffset = await client.offset(link, signal);
        let offset = startOffset;
        let conflicts = 0;
        let lastChunkMs = 0;
        for (;;) {
          const source = await openFile(file, offset, signal);
          let reopen = false;
          try {
            if (source.size < 1 || source.size > VIDEO_UPLOAD_MAX_BYTES || offset > source.size) throw new VideoUploadFailure("LMS_VIDEO_SIZE_INVALID", true);
            const chunks = fixedChunks(source.body, chunkBytes)[Symbol.asyncIterator]();
            while (offset < source.size) {
              // Never start a PATCH that could outlive this attempt; the next slice resumes from Vimeo's offset.
              if (deadline - now() < Math.max(MIN_PATCH_WINDOW_MS, Math.ceil(1.5 * lastChunkMs))) return await handOver(offset > startOffset);
              const next = await chunks.next();
              if (next.done) break;
              const chunk = next.value;
              if (offset + chunk.byteLength > source.size) throw new VideoUploadFailure("LMS_VIDEO_SIZE_INVALID", true);
              const started = now();
              try {
                offset = await client.patch(link, offset, chunk, signal);
              } catch (error) {
                // One conflict per slice: re-read Vimeo's offset and reopen the stream there.
                if (!(error instanceof VimeoUploadError) || error.code !== "VIMEO_OFFSET_CONFLICT" || conflicts++ > 0) throw error;
                offset = await client.offset(link, signal);
                reopen = true;
                break;
              }
              lastChunkMs = Math.max(0, now() - started);
            }
            if (!reopen && offset !== source.size) throw new VideoUploadFailure("LMS_VIDEO_SIZE_INVALID", false);
          } finally { source.cancel(); }
          if (!reopen) break;
        }
        return finalize(providerId);
      }

      async function handOver(advanced: boolean): Promise<string> {
        const stalls = advanced ? 0 : payload.stalls + 1;
        if (stalls > VIDEO_UPLOAD_MAX_STALLS || payload.slice >= 10_000) throw new VideoUploadFailure("VIMEO_UPLOAD_STALLED", true);
        await enqueue(uploadJob({ ...payload, slice: payload.slice + 1, stalls }));
        return "continued";
      }

      async function finalize(providerId: string): Promise<string> {
        let details: Awaited<ReturnType<typeof client.details>> = {};
        try { details = await client.details(providerId, signal); } catch { details = {}; }
        let staging = null as FileRow | null;
        let result = "stale";
        await strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
          const fresh = await readVideoRow(strapi, payload.target, payload.documentId);
          if (!current(fresh) || fresh.uploadStatus !== "UPLOADING") { await enqueue(deleteJob(providerId), trx); return; }
          await strapi.documents(uid).update({ documentId: payload.documentId, data: {
            videoProviderId: providerId, videoThumbnailUrl: details.videoThumbnailUrl ?? null,
            videoDuration: details.videoDuration ?? null, uploadDate: new Date(now()).toISOString(),
            uploadStatus: "READY", videoFile: null,
          } as never });
          // D-01: the replaced video is deleted only once the new one is READY, in the same transaction.
          if (payload.previousProviderId && payload.previousProviderId !== providerId) await enqueue(deleteJob(payload.previousProviderId), trx);
          staging = fresh.videoFile;
          result = "ready";
        });
        if (staging) await removeStaging(staging);
        return result;
      }

      /** FAILED keeps videoFile and videoProviderId, so the admin can retry; the partial video is deleted. */
      async function markFailed(): Promise<void> {
        await strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
          const fresh = await readVideoRow(strapi, payload.target, payload.documentId);
          if (current(fresh)) await strapi.documents(uid).update({ documentId: payload.documentId, data: { uploadStatus: "FAILED" } as never });
          if (payload.providerId) await enqueue(deleteJob(payload.providerId), trx);
        });
      }
    },
  });

  /** Best-effort: the staging upload is removed after the READY commit unless another video record still uses it. */
  async function removeStaging(file: FileRow): Promise<void> {
    try {
      for (const uid of Object.values(VIDEO_TARGETS)) {
        const user = await strapi.db.query(uid as UID.ContentType).findOne({ where: { videoFile: { id: file.id } } });
        if (user) return;
      }
      await strapi.plugin("upload").service("upload").remove(file);
    } catch {
      warn(strapi, "lms.video-upload staging file removal failed: LMS_VIDEO_STAGING_REMOVE_FAILED");
    }
  }
}

/**
 * lms/video-delete: best-effort removal of a Vimeo video no record uses any more. It never deletes an id that any
 * Class Recording or Homework Video row still references (a clone, or a still-current video).
 */
export function createVideoDeleteHandler(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  deps: { transport?: typeof fetch } = {}): RegisteredJobHandler {
  const config = readVideoConfig(strapi);
  const configured = videoUploadConfigured(config);
  const client = createVimeoUploadClient(config, deps.transport);
  const log = (outcome: string, code?: string) => {
    try { strapi.log.info(`lms.video-delete outcome=${outcome}${code ? ` code=${code}` : ""}`); } catch { /* never changes the outcome */ }
  };
  return defineJobHandler<VideoDeletePayload>({
    ...VIDEO_DELETE_JOB,
    attemptMs: 30_000,
    schema: videoDeletePayloadParser,
    eligible: () => isApplicationEnabled("lms", environment) && configured,
    handle: async (payload: VideoDeletePayload, { job, signal }: JobHandlerContext) => {
      if (job.application !== VIDEO_DELETE_JOB.application || job.type !== VIDEO_DELETE_JOB.type
        || job.dedupeKey !== videoDeleteDedupeKey(payload)) throw new Error("LMS_VIDEO_DELETE_JOB_MISMATCH");
      for (const uid of Object.values(VIDEO_TARGETS)) {
        if (await strapi.db.query(uid as UID.ContentType).findOne({ where: { videoProviderId: payload.providerId } })) {
          log("referenced");
          return;
        }
      }
      try {
        log(await client.remove(payload.providerId, signal));
      } catch (error) {
        const code = failureCode(error);
        if (error instanceof VimeoUploadError && error.permanent) { log("refused", code); return; }
        log("retry", code);
        throw sanitized(error);
      }
    },
  });
}
