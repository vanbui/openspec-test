import 'server-only';

import type { NextAuthConfig, Session } from 'next-auth';
import type { JWT } from 'next-auth/jwt';
import Keycloak from 'next-auth/providers/keycloak';
import { REFRESH_TOKEN_ERROR } from './session-token';

export const ACCESS_TOKEN_REFRESH_MARGIN_SECONDS = 60;
export const OIDC_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;
export { REFRESH_TOKEN_ERROR };

export interface OidcConfiguration {
  authUrl: string;
  authSecret: string;
  clientId: string;
  clientSecret: string;
  issuer: string;
}

export interface OidcDisplayIdentity {
  name?: string | null;
  email?: string | null;
}

export interface OidcFactoryOptions {
  application: string;
  readConfiguration: () => OidcConfiguration;
  routes: { signIn: string; error: string; basePath?: string };
  /** Consumer-owned HTTP boundary; never a global credential-bearing client. */
  tokenTransport: (url: string, init: RequestInit) => Promise<Response>;
  now?: () => number;
  /** Domain identity stays consumer-owned; only display fields reach the browser. */
  identityAdapter?: (context: { token: JWT; user: Session['user'] }) => Promise<OidcDisplayIdentity>;
}

export function accessTokenNeedsRefresh(token: JWT, nowSeconds: number): boolean {
  return token.error !== REFRESH_TOKEN_ERROR && !(typeof token.accessToken === 'string'
    && typeof token.accessTokenExpiresAt === 'number'
    && nowSeconds < token.accessTokenExpiresAt - ACCESS_TOKEN_REFRESH_MARGIN_SECONDS);
}

function failedRefresh(token: JWT): JWT {
  const { accessToken: _access, refreshToken: _refresh, accessTokenExpiresAt: _expiry, ...rest } = token;
  // Retain the ID token for the consumer's existing RP-initiated logout path.
  return { ...rest, error: REFRESH_TOKEN_ERROR };
}

class KeycloakRefreshError extends Error {
  constructor(readonly status?: number) {
    super('Keycloak token refresh failed.');
    this.name = 'KeycloakRefreshError';
  }
}

async function refreshTokens(refreshToken: string, config: OidcConfiguration, options: OidcFactoryOptions) {
  let response: Response;
  try {
    response = await options.tokenTransport(`${config.issuer}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token', client_id: config.clientId,
        client_secret: config.clientSecret, refresh_token: refreshToken,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new KeycloakRefreshError();
  }
  if (!response.ok) throw new KeycloakRefreshError(response.status);
  let body: Record<string, unknown>;
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new KeycloakRefreshError(response.status);
  }
  const { access_token: accessToken, expires_in: expiresIn, refresh_token: rotatedRefreshToken, id_token: idToken } = body;
  if (typeof accessToken !== 'string' || typeof expiresIn !== 'number' || !Number.isFinite(expiresIn)) {
    throw new KeycloakRefreshError(response.status);
  }
  return {
    accessToken,
    accessTokenExpiresAt: Math.floor((options.now ?? Date.now)() / 1000) + expiresIn,
    ...(typeof rotatedRefreshToken === 'string' ? { refreshToken: rotatedRefreshToken } : {}),
    ...(typeof idToken === 'string' ? { idToken } : {}),
  };
}

async function refreshedToken(token: JWT, config: OidcConfiguration, options: OidcFactoryOptions): Promise<JWT> {
  const now = options.now ?? Date.now;
  if (!accessTokenNeedsRefresh(token, Math.floor(now() / 1000))) return token;
  if (typeof token.refreshToken !== 'string') return failedRefresh(token);

  try {
    const refreshed = await refreshTokens(token.refreshToken, config, options);
    return {
      ...token,
      accessToken: refreshed.accessToken,
      accessTokenExpiresAt: refreshed.accessTokenExpiresAt,
      refreshToken: refreshed.refreshToken ?? token.refreshToken,
      ...(refreshed.idToken ? { idToken: refreshed.idToken } : {}),
    };
  } catch (error) {
    // The error name only, never a token or response body.
    console.warn(`[${options.application}-auth] ${error instanceof Error ? error.name : 'RefreshError'}`);
    return failedRefresh(token);
  }
}

function errorTypeSuffix(error: Error): string {
  const type = (error as { type?: unknown }).type;
  return typeof type === 'string' ? ` (${type})` : '';
}

/** Pass the returned lazy configuration to the consumer's authentication instance. */
export function createOidcAuthOptions(options: OidcFactoryOptions): () => NextAuthConfig {
  return () => {
    const config = options.readConfiguration();
    return {
      providers: [Keycloak({ clientId: config.clientId, clientSecret: config.clientSecret, issuer: config.issuer })],
      secret: config.authSecret,
      // Default cookie names, encryption, chunking and deletion remain library-owned.
      session: { strategy: 'jwt', maxAge: OIDC_SESSION_MAX_AGE_SECONDS },
      pages: { signIn: options.routes.signIn, error: options.routes.error },
      ...(options.routes.basePath ? { basePath: options.routes.basePath } : {}),
      debug: false,
      logger: {
        error(error: Error) { console.error(`[${options.application}-auth] ${error.name}${errorTypeSuffix(error)}`); },
        warn(code) { console.warn(`[${options.application}-auth] ${code}`); },
        debug() {},
      },
      callbacks: {
        async jwt({ token, account }) {
          if (account) {
            return {
              ...token,
              ...(typeof account.id_token === 'string' ? { idToken: account.id_token } : {}),
              ...(typeof account.access_token === 'string' ? { accessToken: account.access_token } : {}),
              ...(typeof account.refresh_token === 'string' ? { refreshToken: account.refresh_token } : {}),
              ...(typeof account.expires_at === 'number' ? { accessTokenExpiresAt: account.expires_at } : {}),
            };
          }
          return refreshedToken(token, config, options);
        },
        async session({ session, token }) {
          const identity = options.identityAdapter
            ? await options.identityAdapter({ token, user: session.user }) : session.user;
          return {
            expires: session.expires,
            user: { name: identity?.name, email: identity?.email },
            ...(token.error === REFRESH_TOKEN_ERROR ? { error: REFRESH_TOKEN_ERROR } : {}),
          };
        },
      },
    };
  };
}
