import { safeVideoUrl, VIDEO_RESPONSE_MAX_BYTES, type VideoProviderConfiguration } from "./video-provider";

/**
 * The fetch-only Vimeo upload client (quick task 261119-cxl, D-03, D-04). No SDK: one JSON API call creates a tus
 * upload, the bytes go to Vimeo's tus host by PATCH, and later calls read state, details and delete. The bearer token
 * is sent only to https://api.vimeo.com, never to the tus host. Every failure is a closed code: no URL, token, upload
 * link, status text or response body ever reaches an error, a log line or a record.
 */
export const VIDEO_UPLOAD_MAX_BYTES = 524_288_000;
export const VIDEO_UPLOAD_CHUNK_BYTES = 8_388_608;
export const VIMEO_API_ORIGIN = "https://api.vimeo.com";
export const VIMEO_API_TIMEOUT_MS = 10_000;
const ACCEPT = "application/vnd.vimeo.*+json;version=3.4";
const TUS_VERSION = "1.0.0";
const PROVIDER_ID = /^[0-9]{1,20}$/;
const URI = /^\/videos\/([0-9]{1,20})$/;
const UPLOAD_LINK_MAX = 2048;

export type VideoPrivacyView = "disable" | "unlisted";
export type VideoUploadConfiguration = VideoProviderConfiguration & { privacyView?: VideoPrivacyView | string };

export type VimeoUploadErrorCode = "VIMEO_UNAVAILABLE" | "VIMEO_REJECTED" | "VIMEO_FAILED" | "VIMEO_RESPONSE_INVALID"
  | "VIMEO_UPLOAD_LINK_INVALID" | "VIMEO_OFFSET_CONFLICT";
const PERMANENT_CODES = new Set<VimeoUploadErrorCode>(["VIMEO_UNAVAILABLE", "VIMEO_REJECTED", "VIMEO_UPLOAD_LINK_INVALID"]);

/** The message is the code only. `permanent` means a retry cannot succeed. */
export class VimeoUploadError extends Error {
  readonly permanent: boolean;
  constructor(readonly code: VimeoUploadErrorCode) {
    super(code);
    this.name = "VimeoUploadError";
    this.permanent = PERMANENT_CODES.has(code);
  }
}

/** Same token rule as playback's createVideoProvider, plus a closed privacy choice. */
export function videoUploadConfigured(config: VideoUploadConfiguration | null | undefined): config is VideoUploadConfiguration & { accessToken: string } {
  const token = config?.accessToken;
  const view = config?.privacyView;
  return config?.enabled === true && typeof token === "string" && token.trim().length > 0 && !/[\r\n]/.test(token)
    && (view === undefined || view === "disable" || view === "unlisted");
}

/** A tus upload link is a capability: https on vimeo.com only, no userinfo or port, bounded. */
function uploadLink(value: unknown): string {
  if (typeof value !== "string" || value.length > UPLOAD_LINK_MAX) throw new VimeoUploadError("VIMEO_UPLOAD_LINK_INVALID");
  let url: URL;
  try { url = new URL(value); } catch { throw new VimeoUploadError("VIMEO_UPLOAD_LINK_INVALID"); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port
    || (host !== "vimeo.com" && !host.endsWith(".vimeo.com"))) throw new VimeoUploadError("VIMEO_UPLOAD_LINK_INVALID");
  return url.href;
}

function statusFailure(status: number): VimeoUploadError {
  if ([400, 401, 403, 413, 422].includes(status)) return new VimeoUploadError("VIMEO_REJECTED");
  return new VimeoUploadError("VIMEO_FAILED");
}

async function discard(response: Response): Promise<void> {
  try { await response.body?.cancel(); } catch { /* the body is never needed */ }
}

/** Bounded JSON read, as video-provider.ts reads playback metadata. */
async function readJson(response: Response): Promise<unknown> {
  if (!response.body) throw new VimeoUploadError("VIMEO_RESPONSE_INVALID");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > VIDEO_RESPONSE_MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new VimeoUploadError("VIMEO_RESPONSE_INVALID");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof VimeoUploadError) throw error;
    throw new VimeoUploadError("VIMEO_FAILED");
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
  catch { throw new VimeoUploadError("VIMEO_RESPONSE_INVALID"); }
}

function decimal(value: string | null): number {
  if (value === null || !/^[0-9]{1,16}$/.test(value)) throw new VimeoUploadError("VIMEO_RESPONSE_INVALID");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new VimeoUploadError("VIMEO_RESPONSE_INVALID");
  return parsed;
}

function assertProviderId(providerId: string): void {
  if (!PROVIDER_ID.test(providerId)) throw new VimeoUploadError("VIMEO_RESPONSE_INVALID");
}

export type VimeoUploadState = { status: string; uploadLink?: string };
export type VimeoVideoDetails = { videoThumbnailUrl?: string; videoDuration?: number };
export type VimeoUploadClient = ReturnType<typeof createVimeoUploadClient>;

export function createVimeoUploadClient(config: VideoUploadConfiguration | null | undefined, transport: typeof fetch = globalThis.fetch) {
  const configured = videoUploadConfigured(config);
  const token = configured ? config.accessToken : "";
  const view: VideoPrivacyView = config?.privacyView === "unlisted" ? "unlisted" : "disable";

  async function send(url: string, init: RequestInit): Promise<Response> {
    try { return await transport(url, { ...init, redirect: "error" }); }
    catch { throw new VimeoUploadError("VIMEO_FAILED"); }
  }
  const timed = (signal: AbortSignal) => AbortSignal.any([signal, AbortSignal.timeout(VIMEO_API_TIMEOUT_MS)]);

  /** Bearer calls go only to the API origin; the path is built here from validated parts. */
  async function api(method: "GET" | "POST" | "DELETE", path: string, signal: AbortSignal, body?: unknown): Promise<Response> {
    if (!configured) throw new VimeoUploadError("VIMEO_UNAVAILABLE");
    return send(`${VIMEO_API_ORIGIN}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, accept: ACCEPT, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: timed(signal),
    });
  }

  async function apiJson(method: "GET" | "POST", path: string, signal: AbortSignal, body?: unknown): Promise<Record<string, unknown>> {
    const response = await api(method, path, signal, body);
    if (!response.ok) { await discard(response); throw statusFailure(response.status); }
    const data = await readJson(response);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new VimeoUploadError("VIMEO_RESPONSE_INVALID");
    return data as Record<string, unknown>;
  }

  return {
    async create(video: { name: string; size: number; description?: string | null }, signal: AbortSignal): Promise<{ providerId: string; uploadLink: string }> {
      if (!Number.isSafeInteger(video.size) || video.size < 1 || video.size > VIDEO_UPLOAD_MAX_BYTES) throw new VimeoUploadError("VIMEO_REJECTED");
      const name = (typeof video.name === "string" && video.name.trim() ? video.name.trim() : "LMS video").slice(0, 128);
      const description = typeof video.description === "string" && video.description.trim() ? video.description.slice(0, 5000) : undefined;
      // D-03: playback reads the API's MP4 files and never embeds, so the video is not viewable on vimeo.com and
      // cannot be embedded; `unlisted` is the documented fallback for an account plan that refuses `disable`.
      const data = await apiJson("POST", "/me/videos?fields=uri,upload.upload_link", signal, {
        upload: { approach: "tus", size: String(video.size) },
        name,
        ...(description ? { description } : {}),
        privacy: { view, embed: "private", download: false, add: false, comments: "nobody" },
      });
      const match = typeof data.uri === "string" ? URI.exec(data.uri) : null;
      if (!match) throw new VimeoUploadError("VIMEO_RESPONSE_INVALID");
      const upload = data.upload as { upload_link?: unknown } | undefined;
      return { providerId: match[1], uploadLink: uploadLink(upload?.upload_link) };
    },

    /** Later slices re-fetch the upload link here, so it is never persisted. */
    async uploadState(providerId: string, signal: AbortSignal): Promise<VimeoUploadState> {
      assertProviderId(providerId);
      const data = await apiJson("GET", `/videos/${providerId}?fields=upload.status,upload.upload_link`, signal);
      const upload = data.upload as { status?: unknown; upload_link?: unknown } | undefined;
      if (typeof upload?.status !== "string") throw new VimeoUploadError("VIMEO_RESPONSE_INVALID");
      return { status: upload.status, ...(upload.upload_link === undefined || upload.upload_link === null ? {} : { uploadLink: uploadLink(upload.upload_link) }) };
    },

    /** tus HEAD: the offset Vimeo has. No authorization header leaves for the tus host. */
    async offset(link: string, signal: AbortSignal): Promise<number> {
      const target = uploadLink(link);
      const response = await send(target, { method: "HEAD", headers: { "tus-resumable": TUS_VERSION, accept: ACCEPT }, signal: timed(signal) });
      await discard(response);
      if (response.status !== 200) throw statusFailure(response.status);
      return decimal(response.headers.get("upload-offset"));
    },

    /** tus PATCH of one chunk at `offset`; returns the new offset. Bounded by the attempt signal only. */
    async patch(link: string, offset: number, chunk: Uint8Array, signal: AbortSignal): Promise<number> {
      const target = uploadLink(link);
      const response = await send(target, { method: "PATCH", headers: { "tus-resumable": TUS_VERSION, accept: ACCEPT,
        "upload-offset": String(offset), "content-type": "application/offset+octet-stream" }, body: chunk, signal });
      await discard(response);
      if (response.status === 409) throw new VimeoUploadError("VIMEO_OFFSET_CONFLICT");
      if (response.status !== 204) throw statusFailure(response.status);
      const next = decimal(response.headers.get("upload-offset"));
      if (next !== offset + chunk.byteLength) throw new VimeoUploadError("VIMEO_OFFSET_CONFLICT");
      return next;
    },

    /** Thumbnail (largest safe picture link) and duration, when Vimeo reports them. */
    async details(providerId: string, signal: AbortSignal): Promise<VimeoVideoDetails> {
      assertProviderId(providerId);
      const data = await apiJson("GET", `/videos/${providerId}?fields=duration,pictures.sizes.link`, signal);
      const sizes = (data.pictures as { sizes?: unknown } | undefined)?.sizes;
      const links = Array.isArray(sizes) ? sizes.map((size) => safeVideoUrl((size as { link?: unknown } | null)?.link))
        .filter((link): link is string => typeof link === "string" && !link.includes(token)) : [];
      // Vimeo lists picture sizes smallest first.
      const thumbnail = links.length ? links[links.length - 1] : undefined;
      const duration = data.duration;
      return { ...(thumbnail ? { videoThumbnailUrl: thumbnail } : {}),
        ...(typeof duration === "number" && Number.isSafeInteger(duration) && duration >= 0 ? { videoDuration: duration } : {}) };
    },

    /** DELETE a video: 204 deleted, 404 already gone; 401/403 are permanent, anything else is transient. */
    async remove(providerId: string, signal: AbortSignal): Promise<"deleted" | "missing"> {
      assertProviderId(providerId);
      const response = await api("DELETE", `/videos/${providerId}`, signal);
      await discard(response);
      if (response.status === 204) return "deleted";
      if (response.status === 404) return "missing";
      throw new VimeoUploadError(response.status === 401 || response.status === 403 ? "VIMEO_REJECTED" : "VIMEO_FAILED");
    },
  };
}
