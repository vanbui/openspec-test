import { z } from 'zod';
import { documentIdSchema } from '@/features/classes/classes-schema';

/**
 * The same provider hosts the backend admits when it resolves playback (the provider's CDN domain and its
 * progressive redirect path); no embeds or other hosts. The redirect lands on a CDN subdomain, so the
 * browser policy must admit the domain's subdomains for playback to start.
 */
export const playbackSources = ['https://vimeocdn.com', 'https://*.vimeocdn.com', 'https://player.vimeo.com/progressive_redirect/playback/'] as const;
export function safePlaybackUrl(value: string): string | undefined {
  if (value.length > 8192 || /[\s\\]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return undefined;
    return url.hostname === 'vimeocdn.com' || url.hostname.endsWith('.vimeocdn.com') || (url.hostname === 'player.vimeo.com' && url.pathname.startsWith('/progressive_redirect/playback/')) ? url.href : undefined;
  } catch { return undefined; }
}
function safeThumbnail(value: string) {
  if (value.length > 8192 || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash && (url.hostname === 'vimeocdn.com' || url.hostname.endsWith('.vimeocdn.com') || (url.hostname === 'player.vimeo.com' && url.pathname.startsWith('/progressive_redirect/playback/')));
  } catch { return false; }
}
const mediaUrl = z.string().refine(value => !!safePlaybackUrl(value)).transform(value => safePlaybackUrl(value)!);
export const playbackSchema = z.strictObject({
  documentId: documentIdSchema, title: z.string().max(10000).optional(), description: z.string().max(100000).optional(),
  uploadDate: z.iso.datetime({ offset: true }).optional(), uploadStatus: z.enum(['PENDING', 'UPLOADING', 'READY', 'FAILED']).optional(),
  playbackUrl: mediaUrl.optional(), videoThumbnailUrl: z.string().refine(safeThumbnail).optional(), videoDuration: z.number().int().nonnegative().safe().optional(),
}).transform(({ videoThumbnailUrl: _thumbnail, ...media }) => media);
export type Playback = z.infer<typeof playbackSchema>;
export type PlaybackResource = 'recording' | 'homework-video';
export const playbackInputSchema = z.strictObject({ resource: z.enum(['recording', 'homework-video']), id: documentIdSchema, scope: z.string().regex(/^[a-f0-9]{64}$/) });
export const playbackContextSchema = z.strictObject({ classId: documentIdSchema, moduleId: documentIdSchema.optional() });
