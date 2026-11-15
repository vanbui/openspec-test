'use server';
import { playbackInputSchema } from './playback-schema';
import { createPlaybackService, type PlaybackModel } from './playback-service';
import type { Result } from '@/features/shell/result';
export async function refreshPlayback(raw: unknown): Promise<Result<PlaybackModel>> {
  const input = playbackInputSchema.safeParse(raw);
  if (!input.success) return { status: 'refused' };
  const service = createPlaybackService({ baseUrl: process.env.LMS_API_BASE_URL });
  return input.data.resource === 'recording' ? service.recording(input.data.id, input.data.scope) : service.homeworkVideo(input.data.id, input.data.scope);
}
