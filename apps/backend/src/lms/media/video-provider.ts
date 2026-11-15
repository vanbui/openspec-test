/** Only resolved, request-local playback metadata crosses the provider boundary. */
export type VideoPlayback = { playbackUrl: string; videoThumbnailUrl?: string; videoDuration?: number };
export interface VideoProvider {
  resolve(providerId: string): Promise<VideoPlayback>;
}
export type VideoProviderConfiguration = { enabled?: boolean; accessToken?: string };
export const VIDEO_RESPONSE_MAX_BYTES = 256 * 1024;
export const VIDEO_REQUEST_TIMEOUT_MS = 5000;

export function playbackUnavailable(): never {
  throw Object.assign(new Error("LMS playback is unavailable."), { status: 503, name: "ServiceUnavailableError", expose: true });
}

/** Accept only the retained provider's HTTPS media hosts, never embeds, API URLs or userinfo. */
export function safeVideoUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 8192) return undefined;
  try {
    const url = new URL(value);
    const mediaHost = url.hostname === "vimeocdn.com" || url.hostname.endsWith(".vimeocdn.com");
    const mediaRedirect = url.hostname === "player.vimeo.com" && url.pathname.startsWith("/progressive_redirect/playback/");
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && (mediaHost || mediaRedirect) ? url.href : undefined;
  } catch { return undefined; }
}

/** Explicit server configuration is required. There is no public or embed fallback. */
export function createVideoProvider(configuration?: VideoProviderConfiguration, transport: typeof fetch = globalThis.fetch): VideoProvider {
  const token = configuration?.accessToken;
  if (configuration?.enabled !== true || typeof token !== "string" || !token.trim() || /[\r\n]/.test(token)) {
    return { resolve: async () => playbackUnavailable() };
  }
  return { resolve: async (providerId) => {
    if (!/^[0-9]{1,20}$/.test(providerId)) return playbackUnavailable();
    try {
      const response = await transport(`https://api.vimeo.com/videos/${providerId}?fields=files,pictures,duration`, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        signal: AbortSignal.timeout(VIDEO_REQUEST_TIMEOUT_MS), redirect: "error",
      });
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        return playbackUnavailable();
      }
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > VIDEO_RESPONSE_MAX_BYTES) { await reader.cancel(); return playbackUnavailable(); }
          chunks.push(value);
        }
      } finally { reader.releaseLock(); }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
        files?: { type?: unknown; link?: unknown }[];
        pictures?: { sizes?: { link?: unknown }[] }; duration?: unknown;
      };
      const playbackUrl = safeVideoUrl(data.files?.find((file) => file.type === "video/mp4" && safeVideoUrl(file.link))?.link);
      const thumbnail = safeVideoUrl(data.pictures?.sizes?.[0]?.link);
      if (!playbackUrl || playbackUrl.includes(token) || thumbnail?.includes(token)) return playbackUnavailable();
      return { playbackUrl, ...(thumbnail ? { videoThumbnailUrl: thumbnail } : {}),
        ...(Number.isSafeInteger(data.duration) && (data.duration as number) >= 0 ? { videoDuration: data.duration as number } : {}) };
    } catch { return playbackUnavailable(); }
  } };
}
