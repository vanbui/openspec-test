// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('next-auth', () => ({ default: () => ({}) }));
import { validatedReturnTo } from './return-to';
import { lmsCookies } from './cookies';
import { readOidcConfiguration, requestOrigin } from './configuration';
import { oidcAuthOptions } from './oidc';
import { usableAccessToken } from '@idambox/web-auth/session-token';
import { actionReloadPath } from './session-adapter';
import { encode, type JWT } from 'next-auth/jwt';
import { createLmsServerClient } from '@/lib/api/server-client';

const config = {
  authUrl: 'http://localhost:3001', clientId: 'idambox-lms',
  authSecret: 'test-only-generated-in-memory-placeholder', clientSecret: 'fixture-only',
  issuer: 'http://localhost:3901/realm',
};

describe('LMS authentication boundary', () => {
  it('accepts only implemented destinations and validated class identifiers', () => {
    for (const path of ['/dashboard', '/todo', '/profile', '/classes', '/classes/class-123?tab=modules']) expect(validatedReturnTo(path)).toBe(path);
    for (const path of ['/todo?x=1', '/todo/x', 'https://evil.test', '//evil.test', '/%2f/evil.test', '/sign-in', '/api/auth', '/error', '/unknown', '/profile/edit', '/classes/a/homework', '/classes/%252e%252e', '/classes/%2e%2e/sign-in', '/classes/a\\b']) expect(validatedReturnTo(path)).toBe('/dashboard');
  });
  it('preserves bounded homework and own-submission returns, refusing ambiguous input', () => {
    const id = 'a'.repeat(24);
    for (const path of ['/homework', `/homework/${id}`, `/submissions/${id}`, `/homework?page=2&pageSize=100&classId=${id}`]) expect(validatedReturnTo(path)).toBe(path);
    for (const path of ['/homework/x', '/submissions/x', '/homework?page=0', '/homework?page=1&page=2', '/homework?pageSize=101', '/homework?page=9007199254740992', '/homework?returnTo=//evil.test', '/homework?__proto__=evil', '/homework/%252f%252fevil.test', '/homework/%2f%2fevil.test', '/homework/%5cevil.test', `/homework/${id}?next=//evil.test`, `/homework/${id}/edit`, '/homework#private', '/homework?page=1e2']) expect(validatedReturnTo(path), path).toBe('/dashboard');
  });
  it('owns the whole cookie family with secure prefix and library expiry semantics', () => {
    for (const secure of [false, true]) {
      const cookies = lmsCookies(secure);
      expect(Object.keys(cookies)).toHaveLength(7);
      for (const [key, cookie] of Object.entries(cookies)) {
        expect(cookie.name).toContain('lms.authjs.');
        expect(cookie.options).toMatchObject({ secure, httpOnly: true, sameSite: 'lax', path: '/' });
        expect(cookie.name.startsWith('__Host-')).toBe(secure && key === 'csrfToken');
        expect(cookie.options).not.toHaveProperty('domain');
      }
      expect(cookies.pkceCodeVerifier.options.maxAge).toBe(900);
    }
  });
  it('validates app configuration without echoing values', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'development', LMS_AUTH_URL: config.authUrl, LMS_AUTH_SECRET: config.authSecret, LMS_AUTH_KEYCLOAK_ID: config.clientId, LMS_AUTH_KEYCLOAK_SECRET: config.clientSecret, LMS_AUTH_KEYCLOAK_ISSUER: config.issuer };
    expect(readOidcConfiguration(env)).toEqual(config);
    for (const override of [{ LMS_AUTH_URL: 'http://localhost:3000' }, { LMS_AUTH_KEYCLOAK_ID: 'idambox-csrm' }, { LMS_AUTH_SECRET: 'short' }, { LMS_AUTH_KEYCLOAK_ISSUER: 'http://user:private@localhost/realm' }]) expect(() => readOidcConfiguration({ ...env, ...override })).toThrow('LMS');
    expect(() => readOidcConfiguration({ ...env, NODE_ENV: 'production' })).toThrow('https');
    // Behind a TLS edge the origin has no port; plain http and any other port keep the assigned 3001.
    const deployed: NodeJS.ProcessEnv = { ...env, NODE_ENV: 'production', LMS_AUTH_URL: 'https://lms.idambox.localhost', LMS_AUTH_KEYCLOAK_ISSUER: 'https://auth.idambox.localhost/realms/idambox' };
    expect(readOidcConfiguration(deployed).authUrl).toBe('https://lms.idambox.localhost');
    for (const url of ['http://lms.idambox.localhost', 'https://lms.idambox.localhost:8443', 'https://lms.idambox.localhost/lms']) expect(() => readOidcConfiguration({ ...deployed, LMS_AUTH_URL: url })).toThrow('LMS_AUTH_URL');
  });
  it('holds the origin Auth.js acts on, forwarded by the edge or the request\'s own, to one well-formed origin', () => {
    const origin = (headers: Record<string, string>, protocol = 'http:') => requestOrigin(new Headers(headers), protocol);
    expect(origin({ host: 'localhost:3001' })).toBe('http://localhost:3001');
    expect(origin({ host: 'idambox-lms:3001', 'x-forwarded-host': 'lms.idambox.localhost', 'x-forwarded-proto': 'https' })).toBe('https://lms.idambox.localhost');
    expect(origin({ host: 'lms.idambox.localhost' }, 'https:')).toBe('https://lms.idambox.localhost');
    const refused: Record<string, string>[] = [{}, { host: 'evil.test/path' }, { host: 'user@evil.test' }, { host: 'a.test, b.test' }, { host: 'lms.idambox.localhost', 'x-forwarded-proto': 'https,http' }, { host: 'lms.idambox.localhost', 'x-forwarded-proto': 'javascript' }];
    for (const headers of refused) expect(origin(headers)).toBeUndefined();
  });
  it('signs in, refreshes privately, and exposes only safe display identity', async () => {
    const transport = vi.fn(async () => Response.json({ access_token: 'rotated', expires_in: 300, refresh_token: 'rotated-refresh' }));
    const options = oidcAuthOptions(config, transport, () => 100_000);
    expect(options.session).toEqual({ strategy: 'jwt', maxAge: 28800 });
    const jwt = options.callbacks!.jwt!;
    const invoke = (token: JWT, account?: Record<string, unknown>) => jwt({ token, account, user: { id: 'fixture' }, trigger: 'signIn' } as Parameters<typeof jwt>[0]);
    const signed = await invoke({ name: 'Student One' }, { provider: 'keycloak', type: 'oidc', providerAccountId: 'fixture', access_token: 'initial', refresh_token: 'refresh', id_token: 'id-private', expires_at: 150 });
    expect(usableAccessToken(signed, 100)).toBe('initial');
    const refreshed = await invoke(signed!);
    expect(transport).toHaveBeenCalledOnce();
    expect(usableAccessToken(refreshed, 100)).toBe('rotated');
    const forwarded = vi.fn(async (request: Request) => {
      expect(request.headers.get('authorization')).toBe('Bearer rotated');
      expect(request.headers.has('x-lms-dev-identity')).toBe(false);
      expect(request.headers.has('x-csrm-dev-identity')).toBe(false);
      return Response.json({ data: {} });
    });
    await createLmsServerClient({ baseUrl: 'http://localhost:1337/api', getCredentials: async () => ({ authorization: `Bearer ${usableAccessToken(refreshed, 100)}` }), fetch: forwarded }).GET('/v1/lms/me/profile');
    expect(forwarded).toHaveBeenCalledOnce();
    const session = options.callbacks!.session!;
    const browser = await session({ session: { expires: 'later', user: { name: 'Student One', email: 'student@example.test' } }, token: refreshed! } as Parameters<typeof session>[0]);
    expect(browser).toEqual({ expires: 'later', user: { name: 'Student One', email: 'student@example.test' } });
    expect(JSON.stringify(browser)).not.toMatch(/initial|rotated|id-private|refresh/);
  });
  it('fails refresh closed without forwarding stale credentials', async () => {
    const options = oidcAuthOptions(config, async () => Response.json({}, { status: 400 }), () => 100_000);
    const jwt = options.callbacks!.jwt!;
    const failed = await jwt({ token: { accessToken: 'old', refreshToken: 'bad', accessTokenExpiresAt: 101 }, user: { id: 'fixture' }, account: null } as Parameters<typeof jwt>[0]);
    expect(failed).toMatchObject({ error: 'RefreshTokenError' });
    expect(usableAccessToken(failed, 100)).toBeNull();
    expect(failed).not.toHaveProperty('accessToken');
  });
});

describe('server-action session reload', () => {
  afterEach(() => vi.unstubAllEnvs());
  const cookieName = lmsCookies(false).sessionToken.name;
  async function actionHeaders(token: JWT, extra: Record<string, string> = {}) {
    for (const [name, value] of Object.entries({ NODE_ENV: 'development', LMS_AUTH_OIDC_ENABLED: 'true', LMS_DEV_IDENTITY: 'false', LMS_AUTH_URL: config.authUrl, LMS_AUTH_SECRET: config.authSecret, LMS_AUTH_KEYCLOAK_ID: config.clientId, LMS_AUTH_KEYCLOAK_SECRET: config.clientSecret, LMS_AUTH_KEYCLOAK_ISSUER: config.issuer })) vi.stubEnv(name, value);
    const value = await encode({ token, secret: config.authSecret, salt: cookieName, maxAge: 28800 });
    return new Headers({ cookie: `${cookieName}=${value}`, 'next-action': 'retry', referer: 'http://localhost:3001/classes/abc123?page=2', ...extra });
  }
  const live = { name: 'Student One', accessToken: 'access', refreshToken: 'refresh', accessTokenExpiresAt: 200 };
  it('reloads the referring shell page when only the access token has expired', async () => {
    expect(await actionReloadPath(await actionHeaders(live), 300)).toBe('/classes/abc123?page=2');
  });
  it('falls back to the dashboard for a foreign, unimplemented or missing referer', async () => {
    expect(await actionReloadPath(await actionHeaders(live, { referer: 'https://evil.example.test/classes' }), 300)).toBe('/dashboard');
    expect(await actionReloadPath(await actionHeaders(live, { referer: 'http://localhost:3001/api/auth/signout' }), 300)).toBe('/dashboard');
    const headers = await actionHeaders(live); headers.delete('referer');
    expect(await actionReloadPath(headers, 300)).toBe('/dashboard');
  });
  it('ends the session for a live token, a failed refresh, no refresh token, or a non-action request', async () => {
    expect(await actionReloadPath(await actionHeaders(live), 100)).toBeNull();
    expect(await actionReloadPath(await actionHeaders({ ...live, error: 'RefreshTokenError' }), 300)).toBeNull();
    const { refreshToken: _refresh, ...noRefresh } = live;
    expect(await actionReloadPath(await actionHeaders(noRefresh), 300)).toBeNull();
    const page = await actionHeaders(live); page.delete('next-action');
    expect(await actionReloadPath(page, 300)).toBeNull();
    const outsideOidc = await actionHeaders(live);
    vi.stubEnv('LMS_AUTH_OIDC_ENABLED', 'false');
    expect(await actionReloadPath(outsideOidc, 300)).toBeNull();
  });
});

 it('preserves bounded practice returns and rejects malformed or repeated queries', () => {
   const path = '/practice/' + 'j'.repeat(24);
   for (const value of ['/practice', path, path + '?page=2', '/practice?page=9999']) expect(validatedReturnTo(value)).toBe(value);
   for (const value of ['/practice/invalid', path + '?page=0', path + '?page=10000', path + '?page=2&page=3', path + '?setId=foreign', path + '#answer', path + '/attempts']) expect(validatedReturnTo(value)).toBe('/dashboard');
 });

it('preserves implemented progress returns with validated filters only', () => {
  for (const path of ['/progress', '/progress/mastery', '/progress?from=2026-11-01&to=2026-11-12', '/progress/mastery?subjectId=' + 'j'.repeat(24)]) expect(validatedReturnTo(path)).toBe(path);
  for (const path of ['/progress/foreign', '/progress/mastery/foreign', '/progress#private', '/progress?studentId=foreign', '/progress?__proto__=foreign', '/progress?constructor=foreign', '/progress?from=2026-02-30', '/progress?from=2026-11-12&to=2026-11-11', '/progress?subjectId=bad', '/progress?from=2026-11-01&from=2026-11-02']) expect(validatedReturnTo(path)).toBe('/dashboard');
});

it('preserves only bounded contextual announcement returns', () => {
 const id = 'a'.repeat(24), path = `/announcements/${id}?classId=${id}`;
 expect(validatedReturnTo(path)).toBe(path);
 for (const value of [`/announcements/${id}`, path + '&classId=' + id, path + '&page=2', path + '#body', '/announcements/bad?classId=' + id, `/announcements/${id}?classId=bad`]) expect(validatedReturnTo(value)).toBe('/dashboard');
});
it('preserves the all-announcements list with only a class id and a page (plan 16-13)', () => {
  const id = 'a'.repeat(24);
  for (const value of ['/announcements', `/announcements?classId=${id}`, `/announcements?classId=${id}&page=2`, '/announcements?page=3']) expect(validatedReturnTo(value)).toBe(value);
  for (const value of ['/announcements?classId=bad', `/announcements?classId=${id}&classId=${id}`, '/announcements?className=Injected', '/announcements?page=0', '/announcements#top']) expect(validatedReturnTo(value)).toBe('/dashboard');
});

it.each(['materials', 'recordings', 'homework-videos'])('preserves bounded %s returns with parent context', route => {
  const path = `/${route}/${'a'.repeat(24)}?classId=${'b'.repeat(24)}&moduleId=${'c'.repeat(24)}`;
  expect(validatedReturnTo(path)).toBe(path);
  for (const suffix of ['&classId=' + 'd'.repeat(24), '&next=https://evil.test', '#fragment', '&moduleId=bad']) expect(validatedReturnTo(path + suffix)).toBe('/dashboard');
  expect(validatedReturnTo(`/${route}/${'a'.repeat(24)}`)).toBe('/dashboard');
  expect(validatedReturnTo(`/${route}/../private?classId=${'b'.repeat(24)}`)).toBe('/dashboard');
});

it('preserves only implemented assigned-test returns with bounded queries', () => {
  const path = '/tests/' + 't'.repeat(24);
  for (const route of ['/tests', '/tests?page=2', path]) expect(validatedReturnTo(route)).toBe(route);
  for (const route of ['/tests?page=0', '/tests?page=10000', '/tests?page=1&page=2', '/tests?classId=x', '/tests/invalid', path + '?page=1', path + '#fragment', '/tests//evil']) expect(validatedReturnTo(route)).toBe('/dashboard');
});

it('accepts bounded result and analysis returns and rejects suffixes, queries and fragments', () => {
  const base = '/tests/' + 't'.repeat(24);
  for (const suffix of ['result', 'analysis']) {
    const route = `${base}/${suffix}`;
    expect(validatedReturnTo(route)).toBe(route);
    for (const bad of [route + '/extra', route + '?attemptId=x', route + '?page=1', route + '#x', route + '/', route.replace('t'.repeat(24), 'invalid')]) expect(validatedReturnTo(bad)).toBe('/dashboard');
  }
});

it('preserves bounded marking intent and opaque detail returns, refusing ambiguous or unsafe input', () => {
  const id = 'a'.repeat(24);
  for (const path of ['/marking', `/marking/${id}`, `/marking?page=2&pageSize=100&classId=${id}`, `/marking/${id}?page=9999&pageSize=1&classId=${id}`]) expect(validatedReturnTo(path), path).toBe(path);
  for (const path of ['/marking-other', '/marking/invalid', `/marking/${id}/edit`, '/marking#private', '/marking?page=0', '/marking?page=10000', '/marking?page=1e2', '/marking?pageSize=101', '/marking?pageSize=0', '/marking?page=1&page=2', `/marking?classId=${id}&classId=${id}`, '/marking?classId=invalid', '/marking?status=SUBMITTED', '/marking?__proto__=private', '/marking?returnTo=//evil.test', '/marking/%252f%252fevil.test', '/marking/%5cevil.test', `/marking/${id}#private`]) expect(validatedReturnTo(path), path).toBe('/dashboard');
});

it('bounds insights safe returns to opaque ids without queries, fragments or suffixes', () => {
  const path = `/tests/${'t'.repeat(24)}/insights`;
  expect(validatedReturnTo(path)).toBe(path);
  for (const value of [path + '?classId=' + 'c'.repeat(24), path + '#kp', path + '/extra', '/tests/123/insights']) expect(validatedReturnTo(value)).toBe('/dashboard');
});

it('bounds preview safe returns to opaque ids without queries, fragments or future destinations', () => {
  const path = `/tests/${'t'.repeat(24)}/preview`;
  expect(validatedReturnTo(path)).toBe(path);
  for (const value of [path + '?classId=' + 'c'.repeat(24), path + '?attemptId=x', path + '#answer', path + '/extra', '/tests/123/preview']) expect(validatedReturnTo(value)).toBe('/dashboard');
});


it('keeps queue retry intent bounded without accepting transport filters in return URLs', () => {
  const id = 'a'.repeat(24);
  expect(validatedReturnTo(`/marking?page=9999&pageSize=100&classId=${id}`)).toBe(`/marking?page=9999&pageSize=100&classId=${id}`);
  for (const query of ['queue=awaiting-marking', 'page=', 'pageSize=', 'pageSize=25&pageSize=25', 'page=01', 'sort=documentId', 'classId=', '__proto__=x', 'page=2&queue=awaiting-marking']) expect(validatedReturnTo(`/marking?${query}`)).toBe('/dashboard');
});

it('returns to the Phase 18 pages with only their own bounded queries (P18-03)', async () => {
  const { validatedReturnTo } = await import('./return-to');
  const { protectedPath } = await import('./proxy-refresh');
  for (const path of ['/results', '/results?page=2', '/students', '/students?followUp=1', '/teaching/tests']) expect(validatedReturnTo(path), path).toBe(path);
  for (const path of ['/results?page=0', '/results?page=1&page=2', '/results?q=x', '/students?q=Sam', '/students?followUp=2', '/students?followUp=1&followUp=1', '/teaching/tests?x=1', '/teaching/other', '/results#private'])
    expect(validatedReturnTo(path), path).toBe('/dashboard');
  for (const path of ['/todo', '/results', '/students', '/teaching/tests']) expect(protectedPath(path), path).toBe(true);
  // Phase 19 pages.
  for (const path of ['/timetable', '/timetable?week=2026-11-30', `/timetable/sessions/${'a'.repeat(24)}/roll`, '/attendance', `/attendance?classId=${'a'.repeat(24)}&page=2`]) expect(validatedReturnTo(path), path).toBe(path);
  for (const path of ['/timetable?week=monday', '/timetable?x=1', `/timetable/sessions/${'a'.repeat(24)}/roll?x=1`, '/attendance?page=0', '/attendance?q=1']) expect(validatedReturnTo(path), path).toBe('/dashboard');
  for (const path of ['/timetable', `/timetable/sessions/${'a'.repeat(24)}/roll`, '/attendance']) expect(protectedPath(path), path).toBe(true);
  expect(protectedPath('/resultsx')).toBe(false);
});
