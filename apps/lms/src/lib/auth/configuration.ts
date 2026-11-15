import 'server-only';
import { z } from 'zod';
import type { OidcConfiguration } from '@idambox/web-auth/oidc';
import { isAttestedRuntime } from '@/lib/testing/runtime-attestation';

export function enabledFlag(value: string | undefined): boolean {
  if (value === undefined || value === '' || value === 'false') return false;
  if (value === 'true') return true;
  throw new Error('LMS enablement flag must be true or false.');
}

const strictUrl = z.url().refine((value) => {
  const url = new URL(value);
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash;
});
const schema = z.object({
  authUrl: strictUrl, authSecret: z.string().trim().min(32), clientId: z.literal('idambox-lms'),
  clientSecret: z.string().trim().min(1), issuer: strictUrl,
});

export function readOidcConfiguration(env: NodeJS.ProcessEnv): OidcConfiguration {
  const parsed = schema.safeParse({ authUrl: env.LMS_AUTH_URL, authSecret: env.LMS_AUTH_SECRET, clientId: env.LMS_AUTH_KEYCLOAK_ID, clientSecret: env.LMS_AUTH_KEYCLOAK_SECRET, issuer: env.LMS_AUTH_KEYCLOAK_ISSUER });
  if (!parsed.success) throw new Error('LMS authentication configuration is invalid.');
  const config = parsed.data;
  const origin = new URL(config.authUrl);
  for (const value of [env.AUTH_URL, env.NEXTAUTH_URL]) {
    if (value && value !== config.authUrl) throw new Error('LMS requires generic authentication URL overrides to be absent or match LMS_AUTH_URL.');
  }
  // A deployment sits behind a TLS edge on the default https port; every other origin keeps the assigned port 3001.
  const behindTlsEdge = origin.protocol === 'https:' && origin.port === '';
  if ((origin.port !== '3001' && !behindTlsEdge) || origin.pathname !== '/') throw new Error('LMS_AUTH_URL must be an origin on port 3001, or an https origin on the default port.');
  if (env.NODE_ENV === 'production' && !isAttestedRuntime(env) && (origin.protocol !== 'https:' || new URL(config.issuer).protocol !== 'https:')) throw new Error('LMS authentication URLs must use https in production.');
  return { ...config, authUrl: origin.origin, issuer: config.issuer.replace(/\/$/, '') };
}

/**
 * The origin Auth.js acts on for a request (trustHost): the host and protocol a TLS edge forwards, else the request's
 * own. The server's own view of its address is where it listens, never the public name. Undefined when it is not one origin.
 */
export function requestOrigin(headers: Headers, protocol: string): string | undefined {
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  const scheme = (headers.get('x-forwarded-proto') ?? protocol).replace(/:$/, '');
  if (!host || !['http', 'https'].includes(scheme)) return undefined;
  try {
    const url = new URL(`${scheme}://${host}`);
    return url.host === host.toLowerCase() ? url.origin : undefined;
  } catch { return undefined; }
}

export function realmLogoutUrl(config: OidcConfiguration): string {
  const url = new URL(`${config.issuer}/protocol/openid-connect/logout`);
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('post_logout_redirect_uri', new URL(config.authUrl).origin);
  return url.toString();
}
