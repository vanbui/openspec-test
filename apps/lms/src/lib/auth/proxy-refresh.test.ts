// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { encode, decode } from 'next-auth/jwt';
import { createProxySessionRefresh } from '@idambox/web-auth/proxy-refresh';
vi.mock('server-only', () => ({}));
const readSession = vi.hoisted(() => vi.fn());
vi.mock('./oidc', () => ({ auth: readSession }));
import { proxy } from '../../proxy';
import { applySetCookies, endedSessionResponse } from './proxy-refresh';
import { buildContentSecurityPolicy } from '@/lib/security/csp';

const secret = 'ephemeral-unit-fixture-secret-over-32-characters';
const cookieName = 'lms.authjs.session-token';
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
function enableOidc() {
  vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('LMS_AUTH_OIDC_ENABLED', 'true'); vi.stubEnv('LMS_DEV_IDENTITY', 'false');
  vi.stubEnv('LMS_AUTH_URL', 'http://localhost:3001'); vi.stubEnv('LMS_AUTH_SECRET', secret);
  vi.stubEnv('LMS_AUTH_KEYCLOAK_ID', 'idambox-lms'); vi.stubEnv('LMS_AUTH_KEYCLOAK_SECRET', 'fixture'); vi.stubEnv('LMS_AUTH_KEYCLOAK_ISSUER', 'http://localhost:3901/realm');
}
async function cookie(token: Record<string, unknown>) {
  return `${cookieName}=${await encode({ token, secret, salt: cookieName, maxAge: 28800 })}`;
}

describe('refresh before render', () => {
  it('forwards the freshly encrypted token to the same render and the browser', async () => {
    enableOidc();
    const stale = await cookie({ accessToken: 'old', refreshToken: 'refresh', accessTokenExpiresAt: Date.now() / 1000 + 10 });
    const fresh = await cookie({ accessToken: 'fresh', refreshToken: 'rotated', accessTokenExpiresAt: Date.now() / 1000 + 600 });
    readSession.mockImplementation(async ({ res }) => { res.headers.append('set-cookie', `${fresh}; Path=/; HttpOnly; SameSite=Lax`); });
    const response = await proxy(new NextRequest('http://localhost:3001/dashboard', { headers: { cookie: stale } }));
    const forwarded = response.headers.get('x-middleware-request-cookie')!;
    const token = await decode({ token: forwarded.slice(cookieName.length + 1), salt: cookieName, secret });
    expect(token?.accessToken).toBe('fresh');
    expect(response.headers.getSetCookie().join(';')).toContain(fresh);
    expect(readSession).toHaveBeenCalledOnce();
    expect(response.headers.get('cache-control')).toContain('no-store');
    const policy = response.headers.get('content-security-policy');
    expect(response.headers.get('x-middleware-request-content-security-policy')).toBe(policy);
    expect(policy).toContain("'nonce-");
  });
  it('shares one refresh between concurrent requests with the same session, never with a server action', async () => {
    enableOidc();
    const stale = await cookie({ accessToken: 'old', refreshToken: 'single-use', accessTokenExpiresAt: Date.now() / 1000 - 5 });
    const fresh = await cookie({ accessToken: 'fresh', refreshToken: 'rotated', accessTokenExpiresAt: Date.now() / 1000 + 600 });
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    readSession.mockImplementation(async ({ res }) => { await gate; res.headers.append('set-cookie', `${fresh}; Path=/; HttpOnly; SameSite=Lax`); });
    const pages = ['/profile', '/dashboard', '/classes'].map(path => proxy(new NextRequest(`http://localhost:3001${path}`, { headers: { cookie: stale } })));
    const action = proxy(new NextRequest('http://localhost:3001/profile', { method: 'POST', headers: { cookie: stale, 'next-action': 'retry' } }));
    release();
    const responses = await Promise.all(pages);
    await action;
    expect(readSession).toHaveBeenCalledOnce();
    for (const response of responses) expect(response.headers.getSetCookie().join(';')).toContain(fresh);
    // The entry ends with the refresh: a later request refreshes again.
    await proxy(new NextRequest('http://localhost:3001/profile', { headers: { cookie: stale } }));
    expect(readSession).toHaveBeenCalledTimes(2);
  });
  it('discards failed credentials and redirects once with a safe protected return', async () => {
    enableOidc();
    const stale = await cookie({ accessToken: 'old', refreshToken: 'refresh', accessTokenExpiresAt: 1 });
    const failed = await cookie({ error: 'RefreshTokenError', idToken: 'private' });
    readSession.mockImplementation(async ({ res }) => { res.headers.append('set-cookie', `${failed}; Path=/; HttpOnly`); });
    const response = await proxy(new NextRequest('http://localhost:3001/classes/class-one', { headers: { cookie: stale } }));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3001/sign-in?returnTo=%2Fclasses%2Fclass-one&reason=session-ended');
    expect(response.headers.getSetCookie().some((value) => value.includes('Max-Age=0'))).toBe(true);
    expect(response.headers.has('x-middleware-next')).toBe(false);
    expect(await response.text()).not.toContain('old');
    const landing = await proxy(new NextRequest(response.headers.get('location')!));
    expect(landing.headers.get('location')).toBeNull();
    expect(readSession).toHaveBeenCalledOnce();
  });
  it('redirects missing sessions without refresh and never races protocol/server action writes', async () => {
    enableOidc();
    const missing = await proxy(new NextRequest('http://localhost:3001/profile'));
    expect(missing.headers.get('location')).toContain('/sign-in?returnTo=%2Fprofile');
    const token = await cookie({ accessToken: 'old', refreshToken: 'refresh', accessTokenExpiresAt: 1 });
    for (const request of [new NextRequest('http://localhost:3001/api/auth/session', { headers: { cookie: token } }), new NextRequest('http://localhost:3001/dashboard', { method: 'POST', headers: { cookie: token, 'next-action': 'fixture' } })]) await proxy(request);
    expect(readSession).not.toHaveBeenCalled();
  });
  it('cleans all LMS chunks while preserving concurrent CSRM cookies', () => {
    const request = new NextRequest('http://localhost:3001/dashboard', { headers: { cookie: 'lms.authjs.session-token.0=one; lms.authjs.session-token.1=two; authjs.session-token=csrm' } });
    const response = endedSessionResponse(request, true, ['lms.authjs.session-token.2=new; Path=/']);
    const applied = applySetCookies(request.headers.get('cookie'), response.headers.getSetCookie());
    expect(applied).toBe('authjs.session-token=csrm');
  });
  it('fails closed when the session reader throws before issuing cookies', async () => {
    enableOidc();
    readSession.mockRejectedValueOnce(new Error('private upstream details'));
    const stale = await cookie({ accessToken: 'old', refreshToken: 'refresh', accessTokenExpiresAt: 1 });
    const response = await proxy(new NextRequest('http://localhost:3001/dashboard', { headers: { cookie: stale } }));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toContain('reason=session-ended');
    expect(response.headers.has('x-middleware-next')).toBe(false);
    expect(await response.text()).not.toContain('private upstream details');
  });
  it('uses the shared sixty-second refresh boundary and skips fresh sessions', async () => {
    const readSession = vi.fn();
    const reader = createProxySessionRefresh({ authRoutePrefix: '/api/auth', readConfiguration: () => ({ authSecret: secret, authUrl: 'http://localhost:3001' }), readToken: async () => ({ accessToken: 'valid', accessTokenExpiresAt: 161 }), readSession });
    expect(await reader(new NextRequest('http://localhost:3001/dashboard'), () => 100000)).toEqual([]);
    expect(readSession).not.toHaveBeenCalled();
  });
  it('sets fresh nonces and secure production headers without permitting eval', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const first = await proxy(new NextRequest('https://localhost:3001/sign-in'));
    const second = await proxy(new NextRequest('https://localhost:3001/sign-in'));
    expect(first.headers.get('content-security-policy')).not.toBe(second.headers.get('content-security-policy'));
    expect(first.headers.get('content-security-policy')).not.toContain('unsafe-eval');
    expect(first.headers.get('strict-transport-security')).toContain('max-age');
    expect(first.headers.get('x-frame-options')).toBe('DENY');
    expect(() => buildContentSecurityPolicy({ nonce: "bad'", development: false, https: false })).toThrow();
  });
});


it.each(['materials', 'recordings', 'homework-videos'])('preserves missing-session %s deep links before rendering', async route => {
  enableOidc();
  const path = `/${route}/${'a'.repeat(24)}?classId=${'b'.repeat(24)}&moduleId=${'c'.repeat(24)}`;
  const response = await proxy(new NextRequest(`http://localhost:3001${path}`));
  const destination = new URL(response.headers.get('location')!);
  expect(destination.pathname).toBe('/sign-in'); expect(destination.searchParams.get('returnTo')).toBe(path);
  expect(readSession).not.toHaveBeenCalled();
});

it.each(['/tests', '/tests?page=2', '/tests/' + 't'.repeat(24)])('refresh protects assigned-test return %s before render', async path => {
  enableOidc();
  const response = await proxy(new NextRequest(`http://localhost:3001${path}`));
  const destination = new URL(response.headers.get('location')!);
  expect(destination.pathname).toBe('/sign-in'); expect(destination.searchParams.get('returnTo')).toBe(path);
  expect(readSession).not.toHaveBeenCalled();
});

it('protects test routes without matching unrelated prefixes', async () => {
  const { protectedPath } = await import('./proxy-refresh');
  expect(protectedPath('/tests')).toBe(true); expect(protectedPath('/tests/' + 't'.repeat(24))).toBe(true);
  expect(protectedPath('/tests/' + 't'.repeat(24) + '/result')).toBe(true);
  expect(protectedPath('/tests/' + 't'.repeat(24) + '/analysis')).toBe(true);
  expect(protectedPath('/tests-other')).toBe(false); expect(protectedPath('/testing')).toBe(false);
});

const studentRoutes = ['/tests', '/dashboard', '/profile', '/classes', '/homework', '/submissions', '/practice', '/progress', '/announcements', '/materials', '/recordings', '/homework-videos'];
it.each(studentRoutes)('protects %s and descendants, excluding unrelated prefixes', async route => {
  const { protectedPath } = await import('./proxy-refresh');
  expect(protectedPath(route)).toBe(true);
  expect(protectedPath(`${route}/${'a'.repeat(24)}`)).toBe(true);
  expect(protectedPath(`${route}-other`)).toBe(false);
  expect(protectedPath(`${route}work`)).toBe(false);
  enableOidc();
  const response = await proxy(new NextRequest(`http://localhost:3001${route}`));
  expect(new URL(response.headers.get('location')!).pathname).toBe('/sign-in');
  expect(readSession).not.toHaveBeenCalled();
});
it.each(['/sign-in', '/api/auth/session', '/error', '/public', '/'])('leaves unrelated %s outside protected routes', async path => {
  const { protectedPath } = await import('./proxy-refresh');
  expect(protectedPath(path)).toBe(false);
});

it.each(['/marking', '/marking?page=2&pageSize=25', '/marking/' + 'a'.repeat(24)])('protects marking return %s before render', async path => {
  enableOidc();
  const response = await proxy(new NextRequest(`http://localhost:3001${path}`));
  expect(new URL(response.headers.get('location')!).searchParams.get('returnTo')).toBe(path);
  expect(readSession).not.toHaveBeenCalled();
});
it('refreshes a marking detail session for the current render and bounds the protected prefix', async () => {
  const { protectedPath } = await import('./proxy-refresh');
  expect(protectedPath('/marking')).toBe(true); expect(protectedPath('/marking/' + 'a'.repeat(24))).toBe(true);
  expect(protectedPath('/marking-other')).toBe(false);
  enableOidc();
  const stale = await cookie({ accessToken: 'old', refreshToken: 'refresh', accessTokenExpiresAt: 1 });
  const fresh = await cookie({ accessToken: 'fresh', refreshToken: 'rotated', accessTokenExpiresAt: Date.now() / 1000 + 600 });
  readSession.mockImplementation(async ({ res }) => { res.headers.append('set-cookie', `${fresh}; Path=/; HttpOnly`); });
  const response = await proxy(new NextRequest('http://localhost:3001/marking/' + 'a'.repeat(24), { headers: { cookie: stale } }));
  expect(response.headers.get('x-middleware-request-cookie')).toContain(fresh);
  expect(readSession).toHaveBeenCalledOnce();
});
