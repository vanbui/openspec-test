import 'server-only';
import { headers } from 'next/headers';
import { getToken, type JWT } from 'next-auth/jwt';
import { readOidcConfiguration } from './configuration';
import { lmsCookies } from './cookies';
import { validatedReturnTo } from './return-to';
import { resolveRuntimeMode } from './runtime';

export type LmsSession = { displayName: string; email?: string; expires?: string };

export function privateAccessToken(token: JWT | null, nowSeconds = Date.now() / 1000): string | null {
  return token && token.error !== 'RefreshTokenError' && typeof token.accessToken === 'string' && typeof token.accessTokenExpiresAt === 'number' && nowSeconds < token.accessTokenExpiresAt ? token.accessToken : null;
}

export async function readPrivateToken(requestHeaders?: Headers): Promise<JWT | null> {
  if (resolveRuntimeMode(process.env) !== 'oidc') return null;
  const config = readOidcConfiguration(process.env);
  const secureCookie = new URL(config.authUrl).protocol === 'https:';
  const cookieName = lmsCookies(secureCookie).sessionToken.name;
  return getToken({ req: { headers: requestHeaders ?? new Headers(await headers()) }, secret: config.authSecret, secureCookie, cookieName, salt: cookieName });
}

export async function currentSession(): Promise<LmsSession | null> {
  const mode = resolveRuntimeMode(process.env);
  if (mode === 'development') return (await import('./development-adapter')).developmentSession();
  if (mode !== 'oidc') return null;
  const token = await readPrivateToken();
  if (!privateAccessToken(token)) return null;
  // Render reads only the cookie already refreshed by the proxy. No second refresh races.
  return { displayName: typeof token?.name === 'string' && token.name.trim() ? token.name.trim() : 'Signed-in user', ...(typeof token?.email === 'string' ? { email: token.email } : {}), ...(typeof token?.exp === 'number' ? { expires: new Date(token.exp * 1000).toISOString() } : {}) };
}

/**
 * The page to reload when a server action finds an expired access token that the proxy can still refresh, or null.
 * Server actions skip the proxy refresh (it would race sign-out), so only the reload refreshes the session.
 * The page comes from the same-origin Referer, limited to the implemented shell routes.
 */
export async function actionReloadPath(requestHeaders?: Headers, nowSeconds = Date.now() / 1000): Promise<string | null> {
  if (resolveRuntimeMode(process.env) !== 'oidc') return null;
  const current = requestHeaders ?? new Headers(await headers());
  if (!current.has('next-action')) return null;
  const token = await readPrivateToken(current);
  if (!token || token.error === 'RefreshTokenError' || typeof token.refreshToken !== 'string' || privateAccessToken(token, nowSeconds)) return null;
  const origin = new URL(readOidcConfiguration(process.env).authUrl).origin;
  try {
    const referer = new URL(current.get('referer') ?? '');
    return referer.origin === origin ? validatedReturnTo(referer.pathname + referer.search) : '/dashboard';
  } catch { return '/dashboard'; }
}
