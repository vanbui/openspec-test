// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('./private-file-service', () => ({ privateFileIdentity: vi.fn() }));
import { createPlaybackService } from './playback-service';
import { safePlaybackUrl } from './playback-schema';
const id = 'a'.repeat(24), scope = 'b'.repeat(64);
const url = 'https://player.vimeo.com/progressive_redirect/playback/123/file.mp4?signature=opaque';
const media = { documentId: id, title: 'Own recording', playbackUrl: url, uploadStatus: 'READY' };
const actor = async () => ({ scope, operations: ['GET:/api/v1/lms/class_recordings/{recordingId}', 'GET:/api/v1/lms/homework_videos/{videoId}'] });
const options = (fetch: (request: Request) => Promise<Response>) => ({ baseUrl: 'https://strapi.example.test/api', getCredentials: async () => ({ authorization: 'Bearer private-caller' }), fetch });
describe('current scoped playback', () => {
  it.each(['recording', 'homeworkVideo'] as const)('uses distinct %s operation and current credentials without exposing credentials', async kind => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: media }));
    const result = await createPlaybackService(options(fetch), actor)[kind](id, scope);
    expect(result).toEqual({ status: 'available', data: { media, scope } });
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toContain(kind === 'recording' ? '/class_recordings/' : '/homework_videos/');
    expect(request.headers.get('authorization')).toBe('Bearer private-caller'); expect(request.cache).toBe('no-store');
    expect(JSON.stringify(result)).not.toMatch(/Bearer|strapi|private-caller/);
  });
  it('rechecks membership, grants and scope before each request', async () => {
    const fetch = vi.fn(async () => Response.json({ data: media }));
    for (const identity of [async () => undefined, async () => ({ scope, operations: [] }), actor]) {
      const service = createPlaybackService(options(fetch), identity);
      expect(await service.recording('../bad')).toEqual({ status: 'refused' });
      expect(await service.recording(id, 'c'.repeat(64))).toEqual({ status: 'refused' });
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 429, 503])('preserves %s and never caches success', async status => {
    let code = 200;
    const service = createPlaybackService(options(async () => Response.json({ data: media }, { status: code })), actor);
    expect((await service.recording(id)).status).toBe('available'); code = status;
    expect((await service.recording(id)).status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 429: 'rate-limited', 503: 'unavailable' })[status]);
  });
  it.each([
    { ...media, documentId: 'c'.repeat(24) }, { ...media, playbackUrl: 'https://evil.test/video.mp4' },
    { ...media, playbackUrl: 'http://vimeocdn.com/video.mp4' }, { ...media, uploadStatus: 'PENDING' },
    { ...media, providerSecret: 'private' }, { ...media, videoDuration: -1 },
    { ...media, videoThumbnailUrl: 'https://evil.test/image' }, { ...media, title: null },
    { ...media, captions: [] },
  ])('refuses malformed or competing metadata', async body => {
    expect(await createPlaybackService(options(async () => Response.json({ data: body })), actor).recording(id)).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('retains pending metadata without claiming playable media', async () => {
    expect(await createPlaybackService(options(async () => Response.json({ data: { documentId: id, uploadStatus: 'PENDING' } })), actor).recording(id)).toMatchObject({ status: 'available', data: { media: { uploadStatus: 'PENDING' } } });
  });
  it('maps invalid JSON and transport failures', async () => {
    expect(await createPlaybackService(options(async () => new Response('{')), actor).recording(id)).toMatchObject({ status: 'unavailable', reason: 'malformed' });
    expect(await createPlaybackService(options(async () => { throw Error('secret'); }), actor).recording(id)).toEqual({ status: 'unavailable', reason: 'network' });
  });
});
describe('precise playback sources', () => {
  it.each([url, 'https://vimeocdn.com/file.mp4', 'https://vod-progressive.vimeocdn.com/file.mp4'])('accepts %s', value => expect(safePlaybackUrl(value)).toBe(value));
  it.each(['https://player.vimeo.com/video/123', 'https://vimeocdn.com.evil.test/y', 'https://notvimeocdn.com/x', 'https://vimeocdn.com.evil.test/x', 'https://user:secret@vimeocdn.com/x', 'https://vimeocdn.com:444/x', '//vimeocdn.com/x', 'javascript:alert(1)', 'https://vimeocdn.com/x#fragment', 'https://vimeocdn.com/\\x', 'https://api.vimeo.com/videos/123'])('refuses %s', value => expect(safePlaybackUrl(value)).toBeUndefined());
});
