import 'server-only';
import { z } from 'zod';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { privateFileIdentity, type PrivateIdentity } from './private-file-service';
import { playbackSchema, type Playback, type PlaybackResource } from './playback-schema';

export const playbackOperation = (resource: PlaybackResource) => resource === 'recording' ? 'GET:/api/v1/lms/class_recordings/{recordingId}' : 'GET:/api/v1/lms/homework_videos/{videoId}';
export type PlaybackModel = { media: Playback; scope: string };
/** Each read checks current Student membership, grants and Strapi record admission. */
export function createPlaybackService(options: LmsServerClientOptions, identity: () => Promise<PrivateIdentity | undefined> = privateFileIdentity) {
  async function read(resource: PlaybackResource, id: string, expectedScope?: string): Promise<Result<PlaybackModel>> {
    if (!documentIdSchema.safeParse(id).success) return { status: 'refused' };
    const actor = await identity();
    if (!actor || (expectedScope !== undefined && actor.scope !== expectedScope) || !actor.operations.includes(playbackOperation(resource))) return { status: 'refused' };
    try {
      const client = createLmsServerClient(options);
      const result = resource === 'recording'
        ? await client.GET('/v1/lms/class_recordings/{recordingId}', { params: { path: { recordingId: id } } })
        : await client.GET('/v1/lms/homework_videos/{videoId}', { params: { path: { videoId: id } } });
      const failure = responseFailure(result.response); if (failure) return failure;
      const parsed = z.strictObject({ data: playbackSchema }).safeParse(result.data);
      if (!parsed.success || parsed.data.data.documentId !== id || (parsed.data.data.playbackUrl && parsed.data.data.uploadStatus !== 'READY')) return { status: 'unavailable', reason: 'malformed' };
      return { status: 'available', data: { media: parsed.data.data, scope: actor.scope } };
    } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
  }
  return { recording: (id: string, scope?: string) => read('recording', id, scope), homeworkVideo: (id: string, scope?: string) => read('homework-video', id, scope) };
}
