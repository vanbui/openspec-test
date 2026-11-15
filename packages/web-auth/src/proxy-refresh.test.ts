import { NextRequest, NextResponse } from 'next/server';
import type { JWT } from 'next-auth/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { applySetCookies, createProxySessionRefresh } from './proxy-refresh';

const nowSeconds = 1_800_000_000;
const now = () => nowSeconds * 1000;

afterEach(() => vi.useRealTimers());

describe('configured proxy session refresh', () => {
  it('forwards refreshed chunks to the current request and preserves browser Set-Cookie bytes', async () => {
    const setCookies = [
      'authjs.session-token.0=new-first; Path=/; HttpOnly; SameSite=Lax',
      'authjs.session-token.1=new-second; Path=/; HttpOnly; SameSite=Lax',
      'authjs.session-token.2=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
    ];
    const refresh = createProxySessionRefresh({
      authRoutePrefix: '/api/auth/',
      readConfiguration: () => ({ authSecret: 'test-secret', authUrl: 'http://localhost:3000' }),
      readToken: async () => ({ accessToken: 'access', accessTokenExpiresAt: nowSeconds + 30 }),
      readSession: async ({ res }) => {
        for (const cookie of setCookies) res.headers.append('set-cookie', cookie);
      },
    });
    const request = new NextRequest('http://localhost:3000/app', {
      headers: { cookie: 'authjs.session-token.0=old-first; authjs.session-token.1=old-second; authjs.session-token.2=stale; other=kept' },
    });
    const refreshed = await refresh(request, now);
    const headers = new Headers(request.headers);
    const cookie = applySetCookies(headers.get('cookie'), refreshed);
    if (cookie === null) headers.delete('cookie');
    else headers.set('cookie', cookie);
    const response = NextResponse.next({ request: { headers } });
    for (const value of refreshed) response.headers.append('set-cookie', value);

    expect(response.headers.get('x-middleware-request-cookie')).toBe('authjs.session-token.0=new-first; authjs.session-token.1=new-second; other=kept');
    expect(response.headers.getSetCookie()).toEqual(setCookies);
  });

  it.each([
    ['http://localhost:3000', false, 'authjs.session-token'],
    ['https://portal.example', true, '__Secure-authjs.session-token'],
  ])('uses the configured origin %s for token decoding and retains cookie attributes', async (authUrl, secureCookie, cookieName) => {
    const request = new NextRequest(`${authUrl}/app`);
    const readToken = vi.fn(async () => ({ accessToken: 'a', accessTokenExpiresAt: nowSeconds + 60 }));
    const setCookie = `${cookieName}=replacement; Path=/; Expires=Fri, 15 Jan 2027 08:00:00 GMT; HttpOnly;${secureCookie ? ' Secure;' : ''} SameSite=Lax`;
    const refresh = createProxySessionRefresh({
      authRoutePrefix: '/api/auth/',
      readConfiguration: () => ({ authUrl, authSecret: 'configured-secret' }),
      readToken,
      readSession: async ({ res }) => { res.headers.append('set-cookie', setCookie); },
    });

    await expect(refresh(request, now)).resolves.toEqual([setCookie]);
    expect(readToken).toHaveBeenCalledWith({ req: request, secret: 'configured-secret', secureCookie });
  });

  it.each([null, { error: 'RefreshTokenError' }, { accessToken: 'a', accessTokenExpiresAt: nowSeconds + 61 }])(
    'does not reissue cookies for an absent, failed or fresh token: %j', async (token: JWT | null) => {
      const readSession = vi.fn();
      const refresh = createProxySessionRefresh({
        authRoutePrefix: '/api/auth/',
        readConfiguration: () => ({ authUrl: 'http://localhost:3000', authSecret: 'secret' }),
        readToken: async () => token,
        readSession,
      });

      await expect(refresh(new NextRequest('http://localhost:3000/app'), now)).resolves.toEqual([]);
      expect(readSession).not.toHaveBeenCalled();
    },
  );

  it('skips actions and configured auth routes before configuration or session reads, preventing sign-out races', async () => {
    const readConfiguration = vi.fn(() => { throw new Error('configuration must stay lazy'); });
    const readToken = vi.fn();
    const readSession = vi.fn();
    const refresh = createProxySessionRefresh({ authRoutePrefix: '/identity/', readConfiguration, readToken, readSession });

    for (const request of [
      new NextRequest('https://portal.example/app', { method: 'POST', headers: { 'next-action': 'sign-out' } }),
      new NextRequest('https://portal.example/identity/signout'),
      new NextRequest('https://portal.example/identity/callback/keycloak'),
    ]) await expect(refresh(request, now)).resolves.toEqual([]);
    expect(readConfiguration).not.toHaveBeenCalled();
    expect(readToken).not.toHaveBeenCalled();
    expect(readSession).not.toHaveBeenCalled();
  });

  it('reads configuration and cookie state per request without mixing concurrent users', async () => {
    let authUrl = 'http://localhost:3000';
    const refresh = createProxySessionRefresh({
      authRoutePrefix: '/identity/',
      readConfiguration: () => ({ authUrl, authSecret: 'secret' }),
      readToken: async () => ({ accessToken: 'a', accessTokenExpiresAt: nowSeconds }),
      readSession: async ({ req, res }) => {
        await Promise.resolve();
        res.headers.append('set-cookie', `${req.headers.get('cookie')}; Path=/; HttpOnly`);
      },
    });
    authUrl = 'https://portal.example';

    const cookies = await Promise.all(['alice', 'bob'].map((user) => refresh(new NextRequest('https://portal.example/app', {
      headers: { cookie: `__Secure-authjs.session-token=${user}` },
    }), now)));
    expect(cookies).toEqual([
      ['__Secure-authjs.session-token=alice; Path=/; HttpOnly'],
      ['__Secure-authjs.session-token=bob; Path=/; HttpOnly'],
    ]);
  });
});

describe('request cookie application', () => {
  it('removes the cookie header when refresh clears the final chunks', () => {
    const headers = new Headers({ cookie: '__Secure-authjs.session-token.0=old; __Secure-authjs.session-token.1=stale' });
    const cookie = applySetCookies(headers.get('cookie'), [
      '__Secure-authjs.session-token.0=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax',
      '__Secure-authjs.session-token.1=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; HttpOnly; SameSite=Lax',
    ]);
    expect(cookie).toBeNull();
    if (cookie === null) headers.delete('cookie');
    const response = NextResponse.next({ request: { headers } });
    expect(response.headers.get('x-middleware-request-cookie')).toBeNull();
    expect(response.headers.get('x-middleware-override-headers')?.split(',')).not.toContain('cookie');
  });

  it('preserves parsing, ordering, deletion and replacement semantics', () => {
    vi.useFakeTimers();
    vi.setSystemTime(now());
    expect(applySetCookies('other=kept; session=old; session.1=stale; value=a=b; invalid', [
      'session.1=; mAx-aGe=-1',
      'session=new; Expires=Wed, 01 Jan 2031 00:00:00 GMT',
      'expired=; eXpIrEs=Thu, 01 Jan 1970 00:00:00 GMT',
      'malformed',
      'added=yes; Max-Age=3600',
    ])).toBe('other=kept; session=new; value=a=b; added=yes');
    expect(applySetCookies(null, [])).toBeNull();
    expect(applySetCookies('', ['session=new; Path=/'])).toBe('session=new');
    expect(applySetCookies('session=old', [])).toBe('session=old');
  });
});
