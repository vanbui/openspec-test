import { AsyncLocalStorage } from 'node:async_hooks';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { createStrapiClient, parseStrapiRestBase } from '@idambox/strapi-client';

type CataloguePaths = {
  '/entries/{id}': {
    get: {
      parameters: { path: { id: string }; query?: { search?: string; tags?: string[] } };
      responses: { 200: { content: { 'application/json': { data: { title: string } } } } };
    };
  };
};

type MessagePaths = {
  '/messages': {
    post: {
      requestBody: { content: { 'application/json': { message: string } } };
      responses: { 201: { content: { 'application/json': { messageId: number } } } };
    };
  };
};

describe('createStrapiClient', () => {
  it('preserves typed POST streams, delayed bytes, request signals and fresh credentials', async () => {
    let release = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    const abort = new AbortController();
    let token = 'first';
    const fetch = vi.fn(async (_request: Request) => {
      let index = 0;
      return new Response(new ReadableStream<Uint8Array>({
        async pull(c) {
          if (index++ === 0) c.enqueue(new Uint8Array([1]));
          else { await gate; c.enqueue(new Uint8Array([2, 3])); c.close(); }
        },
      }, { highWaterMark: 0 }));
    });
    const client = createStrapiClient<MessagePaths>({ baseUrl: 'https://strapi.test/api',
      getHeaders: async () => ({ authorization: `Bearer ${token}` }), fetch });
    const result = await client.POST('/messages', { body: { message: 'Export' }, parseAs: 'stream', cache: 'no-store', signal: abort.signal });
    expectTypeOf(result.data).toEqualTypeOf<ReadableStream<Uint8Array<ArrayBuffer>> | null | undefined>();
    const reader = result.data!.getReader();
    expect((await reader.read()).value).toEqual(new Uint8Array([1]));
    const next = reader.read(); release(); expect((await next).value).toEqual(new Uint8Array([2, 3]));
    expect((await reader.read()).done).toBe(true);
    const request = fetch.mock.calls[0]![0];
    expect(await request.json()).toEqual({ message: 'Export' });
    expect(request.cache).toBe('no-store'); expect(request.headers.get('authorization')).toBe('Bearer first');
    abort.abort(); expect(request.signal.aborted).toBe(true);
    token = 'second';
    const second = await client.POST('/messages', { body: { message: 'Retry' }, parseAs: 'stream' });
    expect(fetch.mock.calls[1]![0].headers.get('authorization')).toBe('Bearer second');
    await second.data!.cancel();
  });

  it('keeps typed JSON errors separate when the requested success parser is stream', async () => {
    type ExportPaths = { '/export': { post: {
      requestBody: { content: { 'application/json': { data: { requestId: string } } } };
      responses: {
        200: { content: { 'text/csv': string } };
        403: { content: { 'application/json': { error: { code: string } } } };
      };
    } } };
    const client = createStrapiClient<ExportPaths>({ baseUrl: 'https://strapi.test/api', getHeaders: async () => undefined,
      fetch: async () => Response.json({ error: { code: 'DENIED' } }, { status: 403 }) });
    const result = await client.POST('/export', { body: { data: { requestId: 'request' } }, parseAs: 'stream' });
    expectTypeOf(result.error).toEqualTypeOf<{ error: { code: string } } | undefined>();
    expect(result.error).toEqual({ error: { code: 'DENIED' } }); expect(result.data).toBeUndefined();
  });

  it('traverses a caller schema, async credentials and injected transport to a typed response', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: { title: 'First entry' } }));
    const getHeaders = vi.fn(async () => ({
      authorization: 'Bearer outer-credential',
      'x-csrm-identity-token': 'person-access-token',
    }));
    const client = createStrapiClient<CataloguePaths>({
      baseUrl: 'https://strapi.example.test/proxy/api///', getHeaders, fetch,
    });

    expect(getHeaders).not.toHaveBeenCalled();
    const result = await client.GET('/entries/{id}', { params: { path: { id: 'first' } } });

    expectTypeOf(result.data).toEqualTypeOf<{ data: { title: string } } | undefined>();
    expect(result.data).toEqual({ data: { title: 'First entry' } });
    expect(getHeaders).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe('https://strapi.example.test/proxy/api/entries/first');
    expect(request.method).toBe('GET');
    expect(Object.fromEntries(request.headers)).toEqual({
      authorization: 'Bearer outer-credential',
      'x-csrm-identity-token': 'person-access-token',
    });
  });

  it('serializes a second independent schema without losing body encoding or response types', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ messageId: 7 }, { status: 201 }));
    const client = createStrapiClient<MessagePaths>({
      baseUrl: 'http://strapi.example.test/api/',
      getHeaders: async () => ({ authorization: 'Bearer person-token' }),
      fetch,
    });
    const result = await client.POST('/messages', { body: { message: 'Résumé & 安全 / "quoted"' } });

    expectTypeOf(result.data).toEqualTypeOf<{ messageId: number } | undefined>();
    expect(result.data).toEqual({ messageId: 7 });
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe('http://strapi.example.test/api/messages');
    expect(request.method).toBe('POST');
    expect(request.headers.get('content-type')).toBe('application/json');
    expect(Object.fromEntries(request.headers)).toEqual({
      authorization: 'Bearer person-token', 'content-type': 'application/json',
    });
    expect(await request.text()).toBe(String.raw`{"message":"Résumé & 安全 / \"quoted\""}`);
  });

  it('preserves path and query encoding from the typed operation', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: { title: 'Encoded' } }));
    const client = createStrapiClient<CataloguePaths>({
      baseUrl: 'https://strapi.example.test/api', getHeaders: async () => undefined, fetch,
    });
    await client.GET('/entries/{id}', {
      params: { path: { id: 'a/b ?#é' }, query: { search: 'a&b + c/é', tags: ['one two', 'a/b'] } },
    });
    expect(fetch.mock.calls[0]![0].url).toBe(
      'https://strapi.example.test/api/entries/a%2Fb%20%3F%23%C3%A9?search=a%26b%20%2B%20c%2F%C3%A9&tags=one%20two&tags=a%2Fb',
    );
  });

  it.each<Readonly<Record<string, string>>>([
    { authorization: 'Bearer outer-credential', 'x-csrm-identity-token': 'verified-person-token' },
    { authorization: 'Bearer outer-credential', 'x-csrm-dev-identity': 'jane.doe@idambox.com' },
    { authorization: 'Bearer person-token' },
  ])('uses exactly the injected strategy headers: %j', async (headers) => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: { title: 'Entry' } }));
    const client = createStrapiClient<CataloguePaths>({
      baseUrl: 'https://strapi.example.test/api', getHeaders: async () => headers, fetch,
    });
    await client.GET('/entries/{id}', { params: { path: { id: 'first' } } });
    expect(Object.fromEntries(fetch.mock.calls[0]![0].headers)).toEqual(headers);
  });

  it('allows absent identity to reach the backend refusal without synthesizing credentials', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ error: 'Unauthorized' }, { status: 401 }));
    const client = createStrapiClient<CataloguePaths>({
      baseUrl: 'https://strapi.example.test/api', getHeaders: async () => undefined, fetch,
    });
    expect((await client.GET('/entries/{id}', { params: { path: { id: 'first' } } })).response.status).toBe(401);
    expect(Object.fromEntries(fetch.mock.calls[0]![0].headers)).toEqual({});
  });

  it('resolves fresh credentials for every call on the same client', async () => {
    const getHeaders = vi.fn()
      .mockResolvedValueOnce({ authorization: 'Bearer first-token' })
      .mockResolvedValueOnce({ authorization: 'Bearer refreshed-token' })
      .mockResolvedValueOnce(undefined);
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: { title: 'Entry' } }));
    const client = createStrapiClient<CataloguePaths>({ baseUrl: 'https://strapi.example.test/api', getHeaders, fetch });
    for (let index = 0; index < 3; index++) {
      await client.GET('/entries/{id}', { params: { path: { id: 'first' } } });
    }
    expect(getHeaders).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls.map(([request]) => request.headers.get('authorization')))
      .toEqual(['Bearer first-token', 'Bearer refreshed-token', null]);
  });

  it('isolates concurrent people when credential acquisition completes out of order', async () => {
    const identity = new AsyncLocalStorage<string>();
    let releaseFirst = () => {};
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
    let firstArrived = () => {};
    const arrival = new Promise<void>((resolve) => { firstArrived = resolve; });
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: { title: 'Entry' } }));
    const client = createStrapiClient<CataloguePaths>({
      baseUrl: 'https://strapi.example.test/api',
      getHeaders: async () => {
        const person = identity.getStore();
        if (person === 'jane') { firstArrived(); await firstGate; }
        return { authorization: `Bearer ${person}-token` };
      },
      fetch,
    });
    const first = identity.run('jane', () => client.GET('/entries/{id}', { params: { path: { id: 'jane' } } }));
    await arrival;
    await identity.run('bob', () => client.GET('/entries/{id}', { params: { path: { id: 'bob' } } }));
    releaseFirst();
    await first;

    expect(fetch.mock.calls.map(([request]) => [request.url, request.headers.get('authorization')])).toEqual([
      ['https://strapi.example.test/api/entries/bob', 'Bearer bob-token'],
      ['https://strapi.example.test/api/entries/jane', 'Bearer jane-token'],
    ]);
  });

  it.each([
    undefined, '', '   ', 'not a URL', 'https://strapi.example.test',
    'https://strapi.example.test/not-api', 'ftp://strapi.example.test/api',
    'https://operator:private@strapi.example.test/api', 'https://operator@strapi.example.test/api',
    'https://strapi.example.test/api?token=private', 'https://strapi.example.test/api#private',
    'https://strapi.example.test/api?', 'https://strapi.example.test/api#',
  ])('rejects an invalid base before acquiring credentials or invoking transport (%#)', (baseUrl) => {
    const getHeaders = vi.fn(async () => undefined);
    const fetch = vi.fn();
    expect(() => createStrapiClient<CataloguePaths>({ baseUrl, getHeaders, fetch }))
      .toThrow('Strapi API configuration is invalid.');
    expect(getHeaders).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('exposes base validation for consumer configuration adapters', () => {
    expect(parseStrapiRestBase('https://strapi.example.test/proxy/api///')).toBe('https://strapi.example.test/proxy/api');
  });

  it.each([
    null, 'person-token', [], 42,
    { authorization: 42 }, { authorization: '' }, { authorization: 'Bearer ' },
    { authorization: 'Bearer token extra' }, { authorization: 'Bearer token\r\nx-secret: leaked' },
    { 'x-csrm-identity-token': 'token\nextra' }, { 'x-csrm-identity-token': '  ' },
    { 'bad header': 'token' },
  ])('refuses malformed credential acquisition before HTTP (%#)', async (headers) => {
    const fetch = vi.fn();
    const client = createStrapiClient<CataloguePaths>({
      baseUrl: 'https://strapi.example.test/api',
      // Simulate an external callback violating its declared contract.
      getHeaders: vi.fn().mockResolvedValue(headers),
      fetch,
    });
    await expect(client.GET('/entries/{id}', { params: { path: { id: 'first' } } }))
      .rejects.toThrow(/^Strapi request credentials are unavailable\.$/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps token-acquisition failures private and refuses HTTP', async () => {
    const fetch = vi.fn();
    const client = createStrapiClient<CataloguePaths>({
      baseUrl: 'https://strapi.example.test/api',
      getHeaders: async () => { throw new Error('private credential acquisition details'); },
      fetch,
    });
    await expect(client.GET('/entries/{id}', { params: { path: { id: 'first' } } }))
      .rejects.toThrow(/^Strapi request credentials are unavailable\.$/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
