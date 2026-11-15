import type { Core, UID } from "@strapi/strapi";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { resolveLmsMembership } from "../scope/membership";
import { createVideoProvider, playbackUnavailable, safeVideoUrl, type VideoProvider, type VideoProviderConfiguration } from "./video-provider";

export type PlaybackContext = AcademicContext & { set: (name: string, value: string) => unknown };
type Resource = "class-recording" | "homework-video";
type Row = { documentId: string; title: string; description?: string | null; uploadDate?: string | null;
  uploadStatus?: string | null; videoProviderId?: string | null;
  module?: { documentId: string; lmsClass?: { documentId: string } | null } | null };
const denied = (): never => {
  throw Object.assign(new Error("LMS record access is denied."), { status: 403, name: "ForbiddenError", expose: true });
};

export async function servePlayback(host: Core.Strapi, ctx: PlaybackContext, resource: Resource, provider?: VideoProvider) {
  const recording = resource === "class-recording";
  const param = recording ? "recordingId" : "videoId";
  const operation = `GET:/api/v1/lms/${recording ? "class_recordings/{recordingId}" : "homework_videos/{videoId}"}`;
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const rawBody = ctx.request?.body;
  const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) && !Object.keys(rawBody).length ? undefined : rawBody;
  validateLmsInput(`lms/get-${resource}`, { params, query: ctx.query, querystring: ctx.querystring, body });
  ctx.set("Cache-Control", "no-store");
  const admitted = lmsScopeDecision(ctx.state);
  if (!admitted?.projection || admitted.operation !== operation || admitted.params[param] !== params?.[param]) return denied();
  const row = await host.db.query(`api::lms-${resource}.lms-${resource}` as UID.ContentType).findOne({
    where: { documentId: admitted.params[param] }, populate: { module: { populate: { lmsClass: true } } },
  }) as Row | null;
  const classId = row?.module?.lmsClass?.documentId;
  if (!row || row.documentId !== admitted.params[param] || !/^[a-z0-9]{24}$/.test(row.module?.documentId ?? "")
    || !classId || !/^[a-z0-9]{24}$/.test(classId)) return denied();
  const membership = await resolveLmsMembership(host, { documentId: admitted.projection.decision.callerDocumentId });
  if (!admitted.branches.some((branch) => (branch === "student" ? membership.studentClassIds : membership.tutorClassIds).has(classId))) return denied();
  if (row.uploadStatus !== "READY" || !row.videoProviderId) return playbackUnavailable();
  try {
    const resolved = await (provider ?? createVideoProvider(host.config.get<VideoProviderConfiguration | undefined>("lms.videoProvider"))).resolve(row.videoProviderId);
    const playbackUrl = safeVideoUrl(resolved.playbackUrl);
    if (!playbackUrl || (resolved.videoThumbnailUrl !== undefined && !safeVideoUrl(resolved.videoThumbnailUrl))) return playbackUnavailable();
    return { data: { documentId: row.documentId, title: row.title,
      ...(typeof row.description === "string" ? { description: row.description } : {}),
      ...(row.uploadDate ? { uploadDate: row.uploadDate } : {}), uploadStatus: row.uploadStatus, playbackUrl,
      ...(resolved.videoThumbnailUrl ? { videoThumbnailUrl: safeVideoUrl(resolved.videoThumbnailUrl) } : {}),
      ...(Number.isSafeInteger(resolved.videoDuration) && resolved.videoDuration! >= 0 ? { videoDuration: resolved.videoDuration } : {}),
    } };
  } catch { return playbackUnavailable(); }
}
