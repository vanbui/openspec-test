import 'server-only';

import type { JWT } from 'next-auth/jwt';
import type { NextRequest } from 'next/server';
import { accessTokenNeedsRefresh } from './oidc';

export type ProxySessionReader = (context: { req: NextRequest; res: { headers: Headers } }) => Promise<unknown>;

export interface ProxyRefreshOptions {
  authRoutePrefix: string;
  readConfiguration: () => { authSecret: string; authUrl: string };
  readToken: (options: { req: NextRequest; secret: string; secureCookie: boolean }) => Promise<JWT | null>;
  readSession: ProxySessionReader;
}

/** Refresh only before renders that cannot persist their own session cookies. */
export function createProxySessionRefresh(options: ProxyRefreshOptions) {
  return async function refreshedSessionCookies(request: NextRequest, now: () => number = Date.now): Promise<string[]> {
    // Session reads reissue cookies; skip requests whose own writes would race sign-out.
    if (request.headers.has('next-action') || request.nextUrl.pathname.startsWith(options.authRoutePrefix)) return [];

    const config = options.readConfiguration();
    const token = await options.readToken({
      req: request,
      secret: config.authSecret,
      secureCookie: new URL(config.authUrl).protocol === 'https:',
    });
    if (!token || !accessTokenNeedsRefresh(token, Math.floor(now() / 1000))) return [];

    const response = { headers: new Headers() };
    await options.readSession({ req: request, res: response });
    return response.headers.getSetCookie();
  };
}

function isDeletion(attributes: string[]): boolean {
  return attributes.some((attribute) => {
    const [name, value = ''] = attribute.split('=').map((part) => part.trim());
    if (name?.toLowerCase() === 'max-age') return Number(value) <= 0;
    if (name?.toLowerCase() === 'expires') return Date.parse(value) <= Date.now();
    return false;
  });
}

/**
 * Applies Set-Cookie values to a request Cookie header, as the browser would on its
 * next request: a set replaces or adds the cookie, an expiry removes it (Auth.js
 * clears stale session chunks that way). Returns null when no cookie remains.
 */
export function applySetCookies(cookieHeader: string | null, setCookies: readonly string[]): string | null {
  const cookies = new Map<string, string>();
  for (const pair of (cookieHeader ?? '').split(';')) {
    const separator = pair.indexOf('=');
    if (separator > 0) cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
  }

  for (const setCookie of setCookies) {
    const [pair = '', ...attributes] = setCookie.split(';');
    const separator = pair.indexOf('=');
    if (separator <= 0) continue;
    const name = pair.slice(0, separator).trim();
    if (isDeletion(attributes)) cookies.delete(name);
    else cookies.set(name, pair.slice(separator + 1).trim());
  }

  return cookies.size === 0 ? null : [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
}
