import 'server-only';
import NextAuth from 'next-auth';
import { createOidcAuthOptions, type OidcConfiguration } from '@idambox/web-auth/oidc';
import { readOidcConfiguration } from './configuration';
import { lmsCookies } from './cookies';
import { validatedReturnTo } from './return-to';

export function oidcAuthOptions(config: OidcConfiguration, tokenTransport: (url: string, init: RequestInit) => Promise<Response> = fetch, now: () => number = Date.now) {
  const options = createOidcAuthOptions({ application: 'lms', routes: { signIn: '/sign-in', error: '/sign-in' }, readConfiguration: () => config, tokenTransport, now })();
  return {
    ...options,
    // Request origin is checked against the configured application origin before handlers run.
    trustHost: true,
    basePath: '/api/auth',
    cookies: lmsCookies(new URL(config.authUrl).protocol === 'https:'),
    callbacks: {
      ...options.callbacks,
      redirect({ url }: { url: string; baseUrl: string }) {
        let relative = url;
        if (!url.startsWith('/')) {
          try {
            const parsed = new URL(url);
            if (parsed.origin !== new URL(config.authUrl).origin) return `${config.authUrl}/dashboard`;
            relative = `${parsed.pathname}${parsed.search}${parsed.hash}`;
          } catch { return `${config.authUrl}/dashboard`; }
        }
        return `${config.authUrl}${validatedReturnTo(relative)}`;
      },
    },
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => oidcAuthOptions(readOidcConfiguration(process.env)));
