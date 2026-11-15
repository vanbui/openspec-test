export {
  ACCESS_TOKEN_REFRESH_MARGIN_SECONDS,
  OIDC_SESSION_MAX_AGE_SECONDS,
  REFRESH_TOKEN_ERROR,
  accessTokenNeedsRefresh,
  createOidcAuthOptions,
} from './oidc';
export type { OidcConfiguration, OidcDisplayIdentity, OidcFactoryOptions } from './oidc';
export { createReturnToValidator } from './return-to';
export type { ReturnToConfiguration } from './return-to';

/** The only session error exposed to a browser; contains no diagnostic or credential data. */
export type OidcSessionError = typeof import('./oidc').REFRESH_TOKEN_ERROR;
export { applySetCookies, createProxySessionRefresh, type ProxyRefreshOptions, type ProxySessionReader } from './proxy-refresh';
