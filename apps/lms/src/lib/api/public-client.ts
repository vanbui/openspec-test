import 'server-only';
import { createStrapiClient } from '@idambox/strapi-client';
import type { paths } from './generated/schema';
import { forwardClientAddress } from './client-address';

export type LmsPublicClientOptions = {
  readonly baseUrl: string | undefined;
  readonly fetch?: (request: Request) => Promise<Response>;
  /** The visitor's single address, forwarded as one hop that Strapi honours only from a trusted peer. */
  readonly clientAddress?: string;
};

// The only operations a visitor without a session may call (approved in lms-public-enrolment-api).
const publicPaths = new Set(['/api/v1/lms/public/campuses', '/api/v1/lms/public/classes', '/api/v1/lms/enrolments', '/api/v1/lms/family_enrolments']);

/** Anonymous client: never a bearer, development identity or static token (D-10). */
export function createLmsPublicClient(options: LmsPublicClientOptions) {
  const client = createStrapiClient<paths>({ baseUrl: options.baseUrl, getHeaders: async () => undefined, fetch: options.fetch });
  client.use({
    onRequest({ request }) {
      const url = new URL(request.url);
      const path = url.pathname.replace(/^.*?(\/api\/v1\/)/, '$1');
      if (!publicPaths.has(path)) throw new Error('Only public LMS operations are available without a session.');
      const headers = new Headers(request.headers);
      for (const name of ['authorization', 'cookie', 'x-lms-dev-identity']) headers.delete(name);
      forwardClientAddress(headers, options.clientAddress);
      headers.set('Cache-Control', 'private, no-store');
      return new Request(request, { headers, cache: 'no-store' });
    },
  });
  return client;
}
