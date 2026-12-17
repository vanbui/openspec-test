import 'server-only';

import type { JWT } from 'next-auth/jwt';

/**
 * The only session error a browser may see: a code, never a token or a reason. This module imports only types from
 * next-auth, so a session adapter can read a stored token without loading it.
 */
export const REFRESH_TOKEN_ERROR = 'RefreshTokenError';

/**
 * The access token that may still be sent to Strapi, or null. A session whose refresh failed has none, and neither has one
 * whose token has expired: Strapi would refuse it, and the next page request refreshes it.
 */
export function usableAccessToken(token: JWT | null, nowSeconds = Date.now() / 1000): string | null {
  if (!token || token.error === REFRESH_TOKEN_ERROR) return null;
  if (typeof token.accessToken !== 'string' || typeof token.accessTokenExpiresAt !== 'number') return null;
  return nowSeconds < token.accessTokenExpiresAt ? token.accessToken : null;
}
