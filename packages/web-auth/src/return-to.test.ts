import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  createOidcAuthOptions,
  createReturnToValidator,
  REFRESH_TOKEN_ERROR,
  type OidcSessionError,
} from '@idambox/web-auth';
import { REFRESH_TOKEN_ERROR as oidcRefreshError } from '@idambox/web-auth/oidc';

const hostile = [
  '/\t/evil.example', '/\n/evil.example', '/\r\n/evil.example', '/app/\trequests',
  '/app\u0000', '/app\u007f', '/\\evil.example', '/app\\review', '//evil.example',
  '///evil.example', '/\\/evil.example', '/%09/evil.example', '/%0a/evil.example',
  '/%0D%0A/evil.example', '/%5Cevil.example', '/%2F/evil.example', '/%2f%2fevil.example',
  '/.//evil.example', '/%2e//evil.example', 'https://evil.example/app',
  'javascript:alert(1)', 'app/requests', '',
];

describe('configured return paths', () => {
  it('preserves the existing unrestricted same-origin CSRM configuration', () => {
    const validate = createReturnToValidator({ fallback: '/app', allowedRoutes: ['/'] });
    expect(validate('/app/requests?status=submitted#results')).toBe('/app/requests?status=submitted#results');
    expect(validate('//foreign.example')).toBe('/app');
    expect(validate(undefined)).toBe('/app');
    expect(validate('/sign-in')).toBe('/sign-in');
  });

  it.each([
    '/app', '/app/requests/new', '/app/requests/abc123',
    '/app/risks?sort=targetDate%3Aasc&pageSize=25',
    '/app/requests?status=submitted#results',
    '/app/review/requests/abc123?queue=awaiting-requestor',
    '/', '/other', '/sign-in?returnTo=/app', '/app/%', '/app/%252f',
  ])('retains the existing CSRM accepted path %s', (path) => {
    const validate = createReturnToValidator({ fallback: '/app', allowedRoutes: ['/'] });
    expect(validate(path)).toBe(path);
  });

  it.each(hostile)('refuses the existing CSRM hostile value %j', (value) => {
    const validate = createReturnToValidator({ fallback: '/app', allowedRoutes: ['/'] });
    expect(validate(value)).toBe('/app');
    expect(new URL(validate(value), 'https://csrm.example').origin).toBe('https://csrm.example');
  });

  it('preserves normalization, missing values and an explicitly configured alternate fallback', () => {
    const validate = createReturnToValidator({ fallback: '/app/requests', allowedRoutes: ['/'] });
    expect(validate('/app/review/../requests')).toBe('/app/requests');
    expect(validate('/%2e/app')).toBe('/app');
    expect(validate('/app/a b')).toBe('/app/a%20b');
    for (const value of [undefined, null, ...hostile]) expect(validate(value)).toBe('/app/requests');
  });

  it('isolates two configured route prefixes and rejects sign-in loops after normalization', () => {
    const csrm = createReturnToValidator({ fallback: '/app', allowedRoutes: ['/app'] });
    const learning = createReturnToValidator({
      fallback: '/learning/home', allowedRoutes: ['/learning'],
      excludedRoutes: ['/learning/login', '/learning/error'],
    });
    expect(csrm('/app/requests')).toBe('/app/requests');
    expect(learning('/learning/classes?sort=name#results')).toBe('/learning/classes?sort=name#results');
    expect(csrm('/learning/classes')).toBe('/app');
    expect(learning('/app/requests')).toBe('/learning/home');
    for (const path of [
      '/learning-other', '/learning/login', '/learning/login?returnTo=/learning/home',
      '/learning/login/again', '/learning/error#retry', '/learning/classes/../login',
      '/learning/%6Cogin', '/learning%2flogin', '/learning/%256cogin',
      '/learning/%', '/learning%2f..%2foutside',
    ]) expect(learning(path), path).toBe('/learning/home');
    for (const value of hostile) expect(learning(value)).toBe('/learning/home');
  });

  it.each<unknown>([
    undefined, null, {}, { fallback: '', allowedRoutes: ['/'] },
    { fallback: ' ', allowedRoutes: ['/'] }, { allowedRoutes: ['/'] },
    { fallback: '/app' }, { fallback: '/app', allowedRoutes: [] },
    { fallback: '/app', allowedRoutes: [''] }, { fallback: '/app', allowedRoutes: [' '] },
    { fallback: '/app', allowedRoutes: [null] }, { fallback: '/app', allowedRoutes: ['/app/'] },
    { fallback: '/app', allowedRoutes: ['/app?query'] },
    { fallback: '/app', allowedRoutes: ['/%61pp'] },
    { fallback: '/app', allowedRoutes: ['/other'] },
    { fallback: '//fixture-private.example', allowedRoutes: ['/'] },
    { fallback: '/app/../app', allowedRoutes: ['/'] },
    { fallback: '/app', allowedRoutes: ['/app'], excludedRoutes: ['/app'] },
    { fallback: '/app', allowedRoutes: ['/app'], excludedRoutes: [''] },
    { fallback: '/app', allowedRoutes: ['/app'], excludedRoutes: null },
  ])('rejects invalid external route configuration without exposing values: %#', (configuration) => {
    // @ts-expect-error Exercise validation of untrusted runtime configuration.
    expect(() => createReturnToValidator(configuration)).toThrow('Invalid return path configuration.');
    try {
      // @ts-expect-error Exercise validation of untrusted runtime configuration.
      createReturnToValidator(configuration);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      if (error instanceof Error) expect(error.message).toBe('Invalid return path configuration.');
    }
  });

  it('snapshots consumer route arrays', () => {
    const allowedRoutes = ['/learning'];
    const excludedRoutes = ['/learning/login'];
    const validate = createReturnToValidator({ fallback: '/learning', allowedRoutes, excludedRoutes });
    allowedRoutes.push('/app');
    excludedRoutes.length = 0;
    expect(validate('/app')).toBe('/learning');
    expect(validate('/learning/login')).toBe('/learning');
  });
});

describe('public OIDC interface regressions', () => {
  it('exposes the existing closed session error through both public entries', () => {
    const error: OidcSessionError = REFRESH_TOKEN_ERROR;
    expect(error).toBe('RefreshTokenError');
    expect(oidcRefreshError).toBe(error);
  });

  it.each([
    [239, false], [240, true], [241, true], [299, true], [300, true], [301, true],
  ])('refreshes at elapsed second %i with expiry at 300: %s', async (seconds, refreshes) => {
    const transport = vi.fn(async () => Response.json({ access_token: 'new-access', expires_in: 300 }));
    const options = createOidcAuthOptions({
      application: 'learning',
      readConfiguration: () => ({
        authUrl: 'https://learning.example.test', authSecret: 'fixture-session-secret',
        clientId: 'learning-client', clientSecret: 'fixture-client-secret',
        issuer: 'https://identity.example.test/realms/learning',
      }),
      routes: { signIn: '/learning/login', error: '/learning/error' },
      tokenTransport: transport, now: () => seconds * 1000,
    })();
    const callback = options.callbacks?.jwt;
    if (!callback) throw new Error('Missing JWT callback');
    const token = await callback({
      token: { accessToken: 'initial-access', refreshToken: 'initial-refresh', accessTokenExpiresAt: 300 },
      user: { id: 'fixture-user' }, account: null,
    });
    expect(transport).toHaveBeenCalledTimes(refreshes ? 1 : 0);
    expect(token?.accessToken).toBe(refreshes ? 'new-access' : 'initial-access');
  });
});
