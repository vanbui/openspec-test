// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
vi.mock('server-only', () => ({}));
const refresh = vi.hoisted(() => vi.fn(() => { throw new Error('Exam must not read a session'); }));
vi.mock('@/lib/auth/proxy-refresh', () => ({ refreshedRequest: refresh, protectedPath: refresh }));
import { proxy } from '@/proxy';
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
it.each(['true', 'false'])('exam is public with auth mode %s, including stale cookies and server actions', async oidc => {
  vi.stubEnv('LMS_AUTH_OIDC_ENABLED', oidc);
  for (const path of ['/exam', '/exam/' + 'e'.repeat(43), '/exam/invalid']) for (const method of ['GET', 'POST']) {
    const response = await proxy(new NextRequest('http://localhost:3001' + path, { method, headers: { cookie: 'lms.authjs.session-token=expired', ...(method === 'POST' ? { 'next-action': 'fixture' } : {}) } }));
    expect(response.status).toBe(200); expect(response.headers.getSetCookie()).toEqual([]);
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer'); expect(response.headers.get('Cache-Control')).toBe('no-store'); expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
  }
  expect(refresh).not.toHaveBeenCalled();
});
