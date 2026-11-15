import 'server-only';
import createClient, { type Client } from 'openapi-fetch';

export type StrapiClient<Paths extends {}> = Client<Paths>;

export type StrapiClientOptions = {
  readonly baseUrl: string | undefined;
  /** Resolve credentials from the current server request, never shared client state. */
  readonly getHeaders: () => Promise<Readonly<Record<string, string>> | undefined>;
  readonly fetch?: (request: Request) => Promise<Response>;
};

const configurationErrorMessage = 'Strapi API configuration is invalid.';

/** Validate the REST base while retaining a reverse-proxy prefix. */
export function parseStrapiRestBase(value: string | undefined): string {
  if (typeof value !== 'string' || !value.trim() || /[?#]/.test(value)) {
    throw new Error(configurationErrorMessage);
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(configurationErrorMessage);
  }
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username || url.password || url.search || url.hash
  ) {
    throw new Error(configurationErrorMessage);
  }
  const pathname = url.pathname.replace(/\/+$/, '');
  if (pathname !== '/api' && !pathname.endsWith('/api')) {
    throw new Error(configurationErrorMessage);
  }
  return `${url.origin}${pathname}`;
}

/** The caller owns the schema, identity strategy and domain response handling. */
export function createStrapiClient<Paths extends {}>(options: StrapiClientOptions): StrapiClient<Paths> {
  const { getHeaders } = options;
  const client = createClient<Paths>({ baseUrl: parseStrapiRestBase(options.baseUrl), fetch: options.fetch });
  client.use({
    async onRequest({ request }) {
      try {
        const headers = await getHeaders();
        if (headers !== undefined) {
          if (headers === null || typeof headers !== 'object' || Array.isArray(headers)
            || ![Object.prototype, null].includes(Object.getPrototypeOf(headers))) {
            throw new Error();
          }
          for (const [name, value] of Object.entries(headers)) {
            if (typeof value !== 'string' || !value.trim() || value !== value.trim()
              || /[\x00-\x1f\x7f-\x9f]/.test(value)
              || (name.toLowerCase() === 'authorization' && !/^Bearer [A-Za-z0-9._~+\/-]+=*$/i.test(value))) {
              throw new Error();
            }
            request.headers.set(name, value);
          }
        }
      } catch {
        // Callback and Headers errors may contain credential values.
        throw new Error('Strapi request credentials are unavailable.');
      }
      return request;
    },
  });
  return client;
}
