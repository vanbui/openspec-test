import 'server-only';
import { createProxySessionRefresh, applySetCookies, type ProxySessionReader } from '@idambox/web-auth/proxy-refresh';
import { usableAccessToken } from '@idambox/web-auth/session-token';
import { getToken } from 'next-auth/jwt';
import { NextResponse, type NextRequest } from 'next/server';
import { readOidcConfiguration } from './configuration';
import { lmsCookies, isLmsCookie } from './cookies';
import { validatedReturnTo } from './return-to';

export { applySetCookies };
const sharedRefresh = createProxySessionRefresh({
  authRoutePrefix: '/api/auth',
  readConfiguration: () => readOidcConfiguration(process.env),
  readToken: (options) => {
    const cookieName = lmsCookies(options.secureCookie).sessionToken.name;
    return getToken({ ...options, cookieName, salt: cookieName });
  },
  readSession: async (context) => {
    const { auth } = await import('./oidc');
    return (auth as unknown as ProxySessionReader)(context);
  },
});

export function protectedPath(path: string): boolean {
  return ['/marking', '/tests', '/dashboard', '/profile', '/classes', '/homework', '/submissions', '/practice', '/progress', '/announcements', '/materials', '/recordings', '/homework-videos', '/students', '/todo', '/results', '/teaching', '/timetable', '/attendance'].some((route) => path === route || path.startsWith(`${route}/`));
}

export function endedSessionResponse(request: NextRequest, failed: boolean, setCookies: readonly string[] = []) {
  const destination = new URL('/sign-in', request.url);
  destination.searchParams.set('returnTo', validatedReturnTo(request.nextUrl.pathname + request.nextUrl.search));
  if (failed) destination.searchParams.set('reason', 'session-ended');
  const response = NextResponse.redirect(destination);
  response.headers.set('Cache-Control', 'private, no-store');
  for (const cookie of setCookies) response.headers.append('set-cookie', cookie);
  const names = new Set([...request.cookies.getAll().map((cookie) => cookie.name), ...setCookies.map((cookie) => cookie.split('=')[0]!.trim())]);
  for (const name of names) {
    if (isLmsCookie(name)) response.headers.append('set-cookie', `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${name.startsWith('__') ? '; Secure' : ''}`);
  }
  return response;
}

/**
 * Concurrent requests carrying the same session (a page reload and its link prefetches) share one refresh, so a
 * provider that revokes reused refresh tokens never sees the same token twice. Per process; the entry ends with the call.
 */
const inflight = new Map<string, Promise<string[]>>();
export function refreshedSessionCookies(request: NextRequest): Promise<string[]> {
  const key = request.cookies.getAll().filter(cookie => isLmsCookie(cookie.name) && cookie.name.includes('session-token')).map(cookie => `${cookie.name}=${cookie.value}`).sort().join(';');
  if (!key || request.headers.has('next-action')) return sharedRefresh(request);
  const pending = inflight.get(key);
  if (pending) return pending;
  const started = sharedRefresh(request).finally(() => inflight.delete(key));
  inflight.set(key, started);
  return started;
}

/** Decode the forwarded cookie: the current render must never see the stale identity. */
export async function refreshedRequest(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  let setCookies: string[];
  try { setCookies = await refreshedSessionCookies(request); }
  catch {
    requestHeaders.delete('cookie');
    return { requestHeaders, setCookies: [], authenticated: false, failed: true };
  }
  const cookie = applySetCookies(request.headers.get('cookie'), setCookies);
  if (cookie === null) requestHeaders.delete('cookie');
  else requestHeaders.set('cookie', cookie);
  const config = readOidcConfiguration(process.env);
  const secureCookie = new URL(config.authUrl).protocol === 'https:';
  const cookieName = lmsCookies(secureCookie).sessionToken.name;
  const token = await getToken({ req: { headers: requestHeaders }, secret: config.authSecret, secureCookie, cookieName, salt: cookieName });
  return { requestHeaders, setCookies, authenticated: Boolean(usableAccessToken(token)), failed: token?.error === 'RefreshTokenError' || (setCookies.length > 0 && !usableAccessToken(token)) };
}
