// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
import { createLmsPublicClient } from './public-client';

const baseUrl = 'https://strapi.example.test/api';
function recorder() {
  const requests: Request[] = [];
  return { requests, fetch: vi.fn(async (request: Request) => { requests.push(request); return Response.json({ data: [] }); }) };
}

describe('public LMS client', () => {
  it('sends one client address on the three public operations and strips credentials', async () => {
    const { requests, fetch } = recorder();
    const client = createLmsPublicClient({ baseUrl, fetch, clientAddress: '203.0.113.7' });
    await client.GET('/v1/lms/public/campuses', { params: { query: { page: 1, pageSize: 100 } }, headers: { authorization: 'Bearer x', cookie: 'a=b', 'x-lms-dev-identity': 'student', 'x-forwarded-for': '198.51.100.1', 'x-real-ip': '198.51.100.2' } });
    await client.GET('/v1/lms/public/classes');
    await client.POST('/v1/lms/enrolments', { body: {} as never });
    expect(requests).toHaveLength(3);
    for (const request of requests) {
      expect(request.headers.get('x-forwarded-for')).toBe('203.0.113.7');
      for (const name of ['authorization', 'cookie', 'x-lms-dev-identity', 'x-real-ip', 'forwarded']) expect(request.headers.has(name)).toBe(false);
    }
  });
  it.each([undefined, '198.51.100.1, 203.0.113.3', 'not-an-address'])('forwards no address for %j', async clientAddress => {
    const { requests, fetch } = recorder();
    await createLmsPublicClient({ baseUrl, fetch, clientAddress }).GET('/v1/lms/public/classes', { headers: { 'x-forwarded-for': '198.51.100.1' } });
    expect(requests[0].headers.has('x-forwarded-for')).toBe(false);
  });
  it('still refuses any non-public path', async () => {
    const { fetch } = recorder();
    const client = createLmsPublicClient({ baseUrl, fetch, clientAddress: '203.0.113.7' });
    await expect(client.GET('/v1/lms/me' as never)).rejects.toThrow('Only public LMS operations');
    expect(fetch).not.toHaveBeenCalled();
  });
});
