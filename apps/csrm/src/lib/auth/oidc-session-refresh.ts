import 'server-only';

import { createProxySessionRefresh, type ProxySessionReader } from '@idambox/web-auth';
import { readOidcConfiguration } from './oidc-configuration';

export { applySetCookies } from '@idambox/web-auth';

/**
 * Persists refreshed cookies before rendering, where Server Components cannot write
 * them. The proxy forwards the cookies on this request and sends them to the browser.
 * Auth.js stays lazy, and requests that could race sign-out never read the session.
 */
export const refreshedSessionCookies = createProxySessionRefresh({
  authRoutePrefix: '/api/auth/',
  readConfiguration: () => readOidcConfiguration(process.env),
  readToken: async (options) => {
    const { getToken } = await import('next-auth/jwt');
    return getToken(options);
  },
  readSession: async (context) => {
    const { auth } = await import('./oidc-auth');
    // Auth.js's route-handler form appends its Set-Cookie values to `res`.
    return (auth as unknown as ProxySessionReader)(context);
  },
});
