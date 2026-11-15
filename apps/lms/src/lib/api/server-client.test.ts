// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { type LmsCredentials, createLmsServerClient } from './server-client';

const baseUrl = 'https://strapi.example.test/proxy/api';

describe('LMS server transport', () => {
  it('composes /api/v1 and enforces private no-store even if a caller requests caching', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: {} }));
    const client = createLmsServerClient({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer person-one' }), fetch });
    await client.GET('/v1/lms/me/profile', { cache: 'force-cache', headers: { 'Cache-Control': 'public' } });
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe('https://strapi.example.test/proxy/api/v1/lms/me/profile');
    expect(request.cache).toBe('no-store');
    expect(request.headers.get('cache-control')).toBe('private, no-store');
    expect(request.headers.get('authorization')).toBe('Bearer person-one');
  });
  it('fails closed for missing, empty, malformed or failed credentials before any fetch', async () => {
    const fetch = vi.fn(async () => Response.json({}));
    const invalid: (LmsCredentials | undefined)[] = [undefined, {}, { authorization: '' }, { authorization: 'Basic forbidden' }];
    for (const credentials of invalid) {
      const client = createLmsServerClient({ baseUrl, getCredentials: async () => credentials, fetch });
      await expect(client.GET('/v1/lms/me/profile')).rejects.toThrow('credentials are unavailable');
    }
    const client = createLmsServerClient({ baseUrl, getCredentials: async () => { throw new Error('private credential'); }, fetch });
    await expect(client.GET('/v1/lms/me/profile')).rejects.toThrow('Strapi request credentials are unavailable.');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('keeps two overlapping credential contexts independent and resolves on every request', async () => {
    const seen: string[] = [];
    const fetch = async (request: Request) => { seen.push(request.headers.get('authorization')!); return Response.json({ data: {} }); };
    let token = 'person-one';
    const first = createLmsServerClient({ baseUrl, getCredentials: async () => ({ authorization: `Bearer ${token}` }), fetch });
    const second = createLmsServerClient({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer person-two' }), fetch });
    await Promise.all([first.GET('/v1/lms/me/profile'), second.GET('/v1/lms/me/profile')]);
    expect(seen.sort()).toEqual(['Bearer person-one', 'Bearer person-two']);
    token = 'person-one-refreshed';
    await first.GET('/v1/lms/me/profile');
    expect(seen.at(-1)).toBe('Bearer person-one-refreshed');
  });
  it('validates the REST base and stays server-only without browser token imports', () => {
    for (const baseUrl of [undefined, 'https://strapi.example.test', 'https://strapi.example.test/api?secret=x']) {
      expect(() => createLmsServerClient({ baseUrl, getCredentials: async () => undefined })).toThrow('configuration is invalid');
    }
    const source = readFileSync(new URL('./server-client.ts', import.meta.url), 'utf8');
    expect(source).toContain("import 'server-only'");
    expect(source).not.toMatch(/localStorage|sessionStorage|next-auth\/react|@csrm|apps\/csrm/);
  });
});
