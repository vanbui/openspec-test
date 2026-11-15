import 'server-only';

import type { NextAuthConfig } from 'next-auth';
import { createOidcAuthOptions } from '@idambox/web-auth/oidc';
import { keycloakTokenTransport } from '@/lib/api/transport/keycloak-token-client';
import type { OidcConfiguration } from './oidc-configuration';

export { ACCESS_TOKEN_REFRESH_MARGIN_SECONDS, accessTokenNeedsRefresh } from '@idambox/web-auth/oidc';

/** Supplies CSRM configuration and transport while preserving the public session shape. */
export function oidcAuthOptions(config: OidcConfiguration, now: () => number = Date.now): NextAuthConfig {
  return createOidcAuthOptions({
    application: 'csrm',
    routes: { signIn: '/sign-in', error: '/sign-in' },
    readConfiguration: () => ({
      authUrl: config.authUrl,
      authSecret: config.authSecret,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      issuer: config.issuer,
    }),
    tokenTransport: keycloakTokenTransport,
    now,
  })();
}
