import 'server-only';
import { createStrapiClient } from '@idambox/strapi-client';
import { usableAccessToken } from '@idambox/web-auth/session-token';
import type { paths } from './generated/schema';
import { resolveRuntimeMode } from '@/lib/auth/runtime';
import { readPrivateToken } from '@/lib/auth/session-adapter';

export type LmsCredentials = Readonly<Record<string, string>>;
export type LmsServerClientOptions = {
  readonly baseUrl: string | undefined;
  readonly getCredentials?: () => Promise<LmsCredentials | undefined>;
  readonly fetch?: (request: Request) => Promise<Response>;
};

/** Each server request supplies its own credential resolver; no module-level client or token. */
export function createLmsServerClient(options: LmsServerClientOptions) {
  const client = createStrapiClient<paths>({
    baseUrl: options.baseUrl,
    getHeaders: async () => {
      const credentials = await (options.getCredentials ?? currentRequestCredentials)();
      const entries = Object.entries(credentials ?? {});
      const bearer = entries.length === 1 && entries.some(([name, value]) =>
        name.toLowerCase() === 'authorization' && /^Bearer [A-Za-z0-9._~+/-]+=*$/i.test(value));
      const bridge = entries.length === 1 && entries[0]?.[0] === 'x-lms-dev-identity'
        && resolveRuntimeMode(process.env) === 'development'
        && entries[0][1] === (await currentDevelopmentIdentity());
      if (!bearer && !bridge) {
        throw new Error('LMS credentials are unavailable.');
      }
      return credentials;
    },
    fetch: options.fetch,
  });
  client.use({
    onRequest({ request }) {
      const url = new URL(request.url);
      if (!url.pathname.includes('/api/v1/')) throw new Error('LMS requests require a versioned API path.');
      request.headers.set('Cache-Control', 'private, no-store');
      request.headers.set('Pragma', 'no-cache');
      return new Request(request, { cache: 'no-store' });
    },
  });
  return client;
}

async function currentDevelopmentIdentity(): Promise<string | undefined> {
  if (resolveRuntimeMode(process.env) !== 'development') return undefined;
  const { currentDevelopmentActor } = await import('@/lib/auth/development-adapter');
  return (await currentDevelopmentActor())?.email;
}

/** Resolve afresh for each call; shared backend admission remains authoritative. */
export async function currentRequestCredentials(): Promise<LmsCredentials | undefined> {
  const mode = resolveRuntimeMode(process.env);
  if (mode === 'oidc') {
    const token = usableAccessToken(await readPrivateToken());
    return token ? { authorization: `Bearer ${token}` } : undefined;
  }
  if (mode === 'development') {
    const identity = await currentDevelopmentIdentity();
    return identity ? { 'x-lms-dev-identity': identity } : undefined;
  }
  return undefined;
}
