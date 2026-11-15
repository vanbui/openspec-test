import type { Account, NextAuthConfig } from 'next-auth';
import type { JWT } from 'next-auth/jwt';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { createOidcAuthOptions, type OidcFactoryOptions } from './oidc';

const configuration = {
  authUrl: 'https://csrm.example.test',
  authSecret: 'fixture-session-secret-01234567890123456789',
  clientId: 'idambox-csrm',
  clientSecret: 'fixture-client-secret',
  issuer: 'https://identity.example.test/realms/shared',
};

const account: Account = {
  provider: 'keycloak', type: 'oidc', providerAccountId: 'fixture-subject',
  access_token: 'fixture-access', refresh_token: 'fixture-refresh',
  id_token: 'fixture-id', expires_at: 1_800_000_300,
};

function fixture(overrides: Partial<OidcFactoryOptions> = {}) {
  return createOidcAuthOptions({
    application: 'csrm', readConfiguration: () => configuration,
    routes: { signIn: '/sign-in', error: '/sign-in' },
    tokenTransport: async () => Response.json({ access_token: 'fixture-new-access', expires_in: 300 }),
    now: () => 1_800_000_300_000,
    ...overrides,
  })();
}

async function jwt(options: NextAuthConfig, token: JWT, signedInAccount: Account | null = null): Promise<JWT> {
  const callback = options.callbacks?.jwt;
  if (!callback) throw new Error('Missing JWT callback');
  const result = await callback({ token, account: signedInAccount, user: { id: 'fixture-user' } });
  if (!result) throw new Error('Missing JWT');
  return result;
}

async function browserSession(options: NextAuthConfig, token: JWT) {
  const callback = options.callbacks?.session;
  if (!callback) throw new Error('Missing session callback');
  const session = { expires: '2027-01-16T16:00:00.000Z', user: { name: 'Jane Doe', email: 'jane@example.test' } };
  // The callback's union also describes database sessions, which this package never uses.
  return callback({ session, token } as Parameters<typeof callback>[0]);
}

describe('configured OIDC callback path', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); });
  it('signs in, refreshes at 60 seconds and exposes only browser display fields', async () => {
    let seconds = 1_800_000_000;
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const transport = vi.fn(async () => Response.json({ access_token: 'fixture-new-access', expires_in: 300 }));
    const readConfiguration = vi.fn(() => configuration);
    const lazyOptions = createOidcAuthOptions({
      application: 'csrm', readConfiguration,
      routes: { signIn: '/sign-in', error: '/sign-in' },
      tokenTransport: transport, now: () => seconds * 1000,
    });
    expect(readConfiguration).not.toHaveBeenCalled();
    const options = lazyOptions();
    const provider = options.providers[0];
    if (!provider) throw new Error('Missing provider');
    expect(typeof provider === 'function' ? provider() : provider).toMatchObject({
      id: 'keycloak', options: { clientId: 'idambox-csrm', issuer: configuration.issuer },
    });
    expect(options.session).toEqual({ strategy: 'jwt', maxAge: 28800 });
    expect(options.cookies).toBeUndefined();
    expect(options).not.toHaveProperty('useSecureCookies');
    let token = await jwt(options, { name: 'Jane Doe', sub: 'fixture-subject' }, account);
    expect(token.accessToken).toBe('fixture-access');
    seconds = 1_800_000_239;
    token = await jwt(options, token);
    expect(transport).not.toHaveBeenCalled();
    seconds = 1_800_000_240;
    token = await jwt(options, token);
    expect(transport).toHaveBeenCalledWith(`${configuration.issuer}/protocol/openid-connect/token`, expect.objectContaining({
      method: 'POST', cache: 'no-store',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      signal: expect.any(AbortSignal),
      body: new URLSearchParams({ grant_type: 'refresh_token', client_id: 'idambox-csrm', client_secret: 'fixture-client-secret', refresh_token: 'fixture-refresh' }),
    }));
    expect(timeout).toHaveBeenCalledExactlyOnceWith(5000);
    expect(token).toMatchObject({ accessToken: 'fixture-new-access', refreshToken: 'fixture-refresh', accessTokenExpiresAt: 1_800_000_540 });
    expect(await browserSession(options, token)).toEqual({
      expires: '2027-01-16T16:00:00.000Z', user: { name: 'Jane Doe', email: 'jane@example.test' },
    });
  });

  it('isolates a second client, issuer, routes, transport and identity adapter', async () => {
    const requests: { url: string; body: string }[] = [];
    const csrm = fixture();
    const other = fixture({
      application: 'learning',
      readConfiguration: () => ({ ...configuration, authUrl: 'http://learning.example.test',
        issuer: 'https://learning-identity.example.test/realms/other', clientId: 'learning-client',
        clientSecret: 'learning-secret', authSecret: 'learning-session-secret-01234567890123456789' }),
      routes: { signIn: '/learning/login', error: '/learning/error', basePath: '/learning/auth' },
      tokenTransport: async (url, init) => {
        requests.push({ url, body: String(init.body) });
        return Response.json({ access_token: 'learning-access', refresh_token: 'learning-refresh', id_token: 'learning-id', expires_in: 600 });
      },
      identityAdapter: async ({ token }) => ({ name: `Learner ${token.sub}`, email: 'learner@example.test', accessToken: 'must-stay-private' }),
    });
    expect(other.pages).toEqual({ signIn: '/learning/login', error: '/learning/error' });
    expect(other.basePath).toBe('/learning/auth');
    expect(other).not.toHaveProperty('useSecureCookies');
    expect(other.secret).toBe('learning-session-secret-01234567890123456789');
    expect(csrm.pages).toEqual({ signIn: '/sign-in', error: '/sign-in' });
    expect(csrm.basePath).toBeUndefined();
    const [csrmToken, otherToken] = await Promise.all([
      jwt(csrm, await jwt(csrm, { sub: 'person' }, account)),
      jwt(other, await jwt(other, { sub: 'person' }, { ...account, access_token: 'learning-initial', refresh_token: 'learning-initial-refresh' })),
    ]);
    expect(csrmToken.accessToken).toBe('fixture-new-access');
    expect(otherToken).toMatchObject({ accessToken: 'learning-access', refreshToken: 'learning-refresh', idToken: 'learning-id', accessTokenExpiresAt: 1_800_000_900 });
    expect(requests).toEqual([{
      url: 'https://learning-identity.example.test/realms/other/protocol/openid-connect/token',
      body: 'grant_type=refresh_token&client_id=learning-client&client_secret=learning-secret&refresh_token=learning-initial-refresh',
    }]);
    expect(await browserSession(other, otherToken)).toEqual({
      expires: '2027-01-16T16:00:00.000Z', user: { name: 'Learner person', email: 'learner@example.test' },
    });
  });

  it.each([
    ['HTTP refusal', async () => new Response('fixture-private-body', { status: 401 })],
    ['transport rejection', async () => { throw new Error('fixture-private-transport-message'); }],
    ['invalid JSON', async () => new Response('not-json')],
    ['null', async () => Response.json(null)],
    ['array', async () => Response.json([])],
    ['missing access token', async () => Response.json({ expires_in: 300 })],
    ['non-string access token', async () => Response.json({ access_token: 7, expires_in: 300 })],
    ['string expiry', async () => Response.json({ access_token: 'new', expires_in: '300' })],
    ['missing expiry', async () => Response.json({ access_token: 'new' })],
    ['nonfinite expiry', async () => new Response('{"access_token":"new","expires_in":1e400}')],
  ])('strips refresh credentials and exposes only the closed error on %s', async (_label, tokenTransport) => {
    const transport = vi.fn(tokenTransport);
    const options = fixture({ tokenTransport: transport });
    const token = await jwt(options, await jwt(options, { name: 'Jane Doe' }, account));
    expect(token).toEqual({ name: 'Jane Doe', idToken: 'fixture-id', error: 'RefreshTokenError' });
    expect(await browserSession(options, token)).toEqual({
      expires: '2027-01-16T16:00:00.000Z', user: { name: 'Jane Doe', email: 'jane@example.test' }, error: 'RefreshTokenError',
    });
    expect(await jwt(options, token)).toEqual(token);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith(`[csrm-auth] ${_label === 'null' ? 'TypeError' : 'KeycloakRefreshError'}`);
  });

  it('fails closed without a refresh token and removes credentials from an already failed token', async () => {
    const transport = vi.fn();
    const options = fixture({ tokenTransport: transport });
    expect(await jwt(options, { accessToken: 'expired', accessTokenExpiresAt: 1 })).toEqual({ error: 'RefreshTokenError' });
    const alreadyFailed = { error: 'RefreshTokenError', accessToken: 'stale', refreshToken: 'stale', accessTokenExpiresAt: 1 };
    expect(await jwt(options, alreadyFailed)).toBe(alreadyFailed);
    expect(transport).not.toHaveBeenCalled();
  });

  it.each([null, 7, {}, [], true])('ignores non-string optional refresh fields: %j', async (optional) => {
    const options = fixture({ tokenTransport: async () => Response.json({
      access_token: 'new', expires_in: 300, refresh_token: optional, id_token: optional,
    }) });
    const result = await jwt(options, await jwt(options, {}, account));
    expect(result).toEqual({ accessToken: 'new', accessTokenExpiresAt: 1_800_000_600,
      refreshToken: 'fixture-refresh', idToken: 'fixture-id' });
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each([
    { access_token: '', expires_in: 0, refresh_token: '', id_token: '' },
    { access_token: ' ', expires_in: -1, refresh_token: ' ', id_token: ' ' },
  ])('accepts string tokens and finite expiry exactly as the existing transport: %j', async (body) => {
    const options = fixture({ tokenTransport: async () => Response.json(body) });
    expect(await jwt(options, await jwt(options, {}, account))).toEqual({
      accessToken: body.access_token, accessTokenExpiresAt: 1_800_000_300 + body.expires_in,
      refreshToken: body.refresh_token, idToken: body.id_token || 'fixture-id',
    });
  });

  it.each([undefined, null, 7, {}])('fails without transport for non-string refresh token: %j', async (refreshToken) => {
    const transport = vi.fn();
    const options = fixture({ tokenTransport: transport });
    expect(await jwt(options, { accessToken: 'expired', accessTokenExpiresAt: 1, refreshToken })).toEqual({ error: 'RefreshTokenError' });
    expect(transport).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it.each(['', ' '])('attempts refresh for a string refresh token: %j', async (refreshToken) => {
    const transport = vi.fn<OidcFactoryOptions['tokenTransport']>(async () => Response.json({ access_token: 'new', expires_in: 300 }));
    const options = fixture({ tokenTransport: transport });
    expect(await jwt(options, { refreshToken })).toMatchObject({ accessToken: 'new', refreshToken });
    expect(transport).toHaveBeenCalledOnce();
    expect(new URLSearchParams(String(transport.mock.calls[0]?.[1]?.body)).get('refresh_token')).toBe(refreshToken);
  });

  it.each(['csrm', 'learning'])('logs exact names, type codes and warning codes for %s', (application) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const options = fixture({ application });
    options.logger?.error?.(Object.assign(new Error('private-message', { cause: { token: 'private-token' } }), {
      name: 'CallbackError', type: 'OAuthCallbackError', config: { secret: 'private-secret' },
    }));
    options.logger?.error?.(new Error('private-message'));
    options.logger?.error?.(Object.assign(new Error('private-message'), { type: 7 }));
    options.logger?.warn?.('env-url-basepath-redundant');
    options.logger?.debug?.('private-token', { token: 'private-token' });
    expect(error.mock.calls).toEqual([
      [`[${application}-auth] CallbackError (OAuthCallbackError)`],
      [`[${application}-auth] Error`], [`[${application}-auth] Error`],
    ]);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith(`[${application}-auth] env-url-basepath-redundant`);
    expect(debug).not.toHaveBeenCalled();
  });

  it('uses the consumer prefix and sanitized refresh error name for transport throws', async () => {
    const options = fixture({ application: 'learning', tokenTransport: async () => { throw 'private-token'; } });
    expect(await jwt(options, { refreshToken: 'old' })).toEqual({ error: 'RefreshTokenError' });
    expect(console.warn).toHaveBeenCalledExactlyOnceWith('[learning-auth] KeycloakRefreshError');
  });
});
