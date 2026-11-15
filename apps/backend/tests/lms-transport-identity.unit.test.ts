import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { Core } from '@strapi/strapi';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApplicationAccessTokenVerifier } from '../src/keycloak/access-token-verifier';
import { createKeycloakAuthStrategy, registerKeycloakAuthStrategy } from '../src/platform/keycloak-auth-strategy';
import { evaluateFunctionApiGate } from '../src/platform/function-api-gate';
import type { GrantReader } from '../src/platform/effective-grants';
import identityMiddleware from '../src/middlewares/csrm-keycloak-identity';

type Row = { documentId: string; externalSubject: string; accountStatus: string; email?: string };
const active: Row = { documentId: 'person', externalSubject: 'subject', accountStatus: 'active', email: 'person@example.test' };
function host(rows: Row[] = [active], fail = false) {
  const warnings: string[] = [];
  const strapi = { documents: () => ({ findMany: async ({ filters }: { filters: Record<string, { $eq: string }> }) => {
    if (fail) throw new Error('private-provider-value');
    return rows.filter(row => Object.entries(filters).every(([key, value]) => row[key as keyof Row] === value.$eq));
  } }), log: { warn: (message: string) => warnings.push(message) } } as unknown as Core.Strapi;
  return { strapi, warnings };
}
function context(authorization = '', extra: Record<string, string> = {}) {
  const headers = { authorization, ...extra };
  return { get: (name: string) => headers[name.toLowerCase() as keyof typeof headers] ?? '', state: {} as Record<string, unknown> };
}
const binding = { subject: 'subject', clientId: 'csrm-client', application: 'csrm' as const };
const CSRM_DENIED = { message: 'CSRM FunctionAPI access is denied.', status: 403 };

test('single bearer binds either application and ignores query/header application hints', async () => {
  for (const application of ['csrm', 'lms'] as const) {
    let calls = 0;
    const strategy = createKeycloakAuthStrategy(host().strapi, async token => {
      assert.equal(token, 'user-token'); calls++; return { ...binding, application, clientId: `${application}-client` };
    });
    const ctx = context('Bearer user-token', { 'x-idambox-application': application === 'lms' ? 'csrm' : 'lms' });
    ctx.state.idamboxUser = { documentId: 'spoofed' };
    assert.equal((await strategy.authenticate(ctx)).authenticated, true);
    assert.equal(calls, 1);
    assert.deepEqual(ctx.state, { idamboxUser: { documentId: 'person' }, idamboxClient: { application, clientId: `${application}-client` } });
    await identityMiddleware(undefined, { strapi: host().strapi })(ctx, async () => undefined);
    assert.deepEqual(ctx.state.idamboxClient, { application, clientId: `${application}-client` });
  }
});

test('missing, malformed, static and SCIM credentials cannot reuse pre-set identity', async () => {
  const saved = process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION;
  process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = 'true';
  try {
    assert.equal((await createKeycloakAuthStrategy(host().strapi).authenticate(context())).authenticated, false);
    for (const authorization of ['', 'Basic token', 'Bearer', 'Bearer one two', 'Bearer one,Bearer two', 'Bearer source-token', 'Bearer static-token']) {
      let calls = 0;
      const strategy = createKeycloakAuthStrategy(host().strapi, async () => { calls++; throw new Error('private-token'); });
      const ctx = context(authorization, { 'x-csrm-identity-token': 'legacy-token', 'x-csrm-dev-identity': active.email! });
      ctx.state.idamboxUser = { documentId: 'spoofed' }; ctx.state.idamboxClient = binding;
      await assert.rejects(strategy.authenticate(ctx), CSRM_DENIED);
      assert.deepEqual(ctx.state, {});
      assert.equal(calls, /^Bearer [A-Za-z0-9._~+\/-]+=*$/i.test(authorization) ? 1 : 0);
    }
  } finally { if (saved === undefined) delete process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION; else process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = saved; }
});

test('exactly one active subject is mandatory; lookup and verifier failures expose no credential', async () => {
  for (const rows of [[], [{ ...active, accountStatus: 'inactive' }], [active, { ...active, documentId: 'duplicate' }]]) {
    const ctx = context('Bearer private-token');
    await assert.rejects(createKeycloakAuthStrategy(host(rows).strapi, async () => binding).authenticate(ctx), CSRM_DENIED);
    assert.deepEqual(ctx.state, {});
  }
  for (const lookupError of [false, true]) {
    const { strapi, warnings } = host([active], lookupError);
    const strategy = createKeycloakAuthStrategy(strapi, async () => { if (!lookupError) throw new Error('private-token'); return binding; });
    await assert.rejects(strategy.authenticate(context('Bearer private-token')), CSRM_DENIED);
    assert.equal(warnings.join().includes('private'), false);
  }
  const ctx = context('Bearer user-token');
  assert.equal((await createKeycloakAuthStrategy(host([active, { ...active, documentId: 'retired', accountStatus: 'inactive' }]).strapi, async () => binding).authenticate(ctx)).authenticated, true);
});

test('real verifier rejects issuer, audience, azp, time, signature, ID and source tokens before binding', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const other = await generateKeyPair('RS256');
  const issuer = 'https://identity.example.test/realms/idambox';
  const verify = createApplicationAccessTokenVerifier({ issuer, clientId: 'csrm-client', clientIds: ['csrm-client', 'lms-client'],
    clientApplications: { 'csrm-client': 'csrm', 'lms-client': 'lms' }, requestTimeoutMs: 1000 },
  createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), alg: 'RS256', kid: 'test' }] }));
  const sign = (overrides: Record<string, unknown> = {}, key = privateKey) => new SignJWT({
    iss: issuer, aud: ['csrm-client', 'lms-client'], azp: 'csrm-client', typ: 'Bearer', sub: 'subject',
    exp: Math.floor(Date.now() / 1000) + 300, ...overrides,
  }).setProtectedHeader({ alg: 'RS256', kid: 'test' }).sign(key);
  const strategy = createKeycloakAuthStrategy(host().strapi, verify);
  for (const application of ['csrm', 'lms']) {
    const ctx = context(`Bearer ${await sign({ azp: `${application}-client` })}`);
    assert.equal((await strategy.authenticate(ctx)).authenticated, true);
    assert.deepEqual(ctx.state.idamboxClient, { clientId: `${application}-client`, application });
  }
  for (const claims of [{ iss: issuer + '/wrong' }, { aud: 'unknown' }, { azp: 'unknown' }, { azp: undefined },
    { aud: 'csrm-client', azp: 'lms-client' }, { exp: 1 }, { nbf: Math.floor(Date.now() / 1000) + 600 }, { typ: 'ID' }, { sub: undefined }]) {
    const ctx = context(`Bearer ${await sign(claims)}`);
    await assert.rejects(strategy.authenticate(ctx), CSRM_DENIED);
    assert.deepEqual(ctx.state, {});
  }
  await assert.rejects(strategy.authenticate(context(`Bearer ${await sign({}, other.privateKey)}`)), CSRM_DENIED);
  await assert.rejects(strategy.authenticate(context('Bearer scim-source-secret')), CSRM_DENIED);
});

test('a verified token without an active user is refused with the route application\'s own denial', async () => {
  const ctx = context('Bearer user-token');
  ctx.state.route = { config: { policies: ['global::idambox-app-enabled', { name: 'global::idambox-function-api', config: { application: 'lms' } }] } };
  await assert.rejects(createKeycloakAuthStrategy(host([]).strapi, async () => ({ ...binding, application: 'lms' })).authenticate(ctx),
    { message: 'LMS FunctionAPI access is denied.', status: 403 });
  assert.equal(ctx.state.idamboxUser, undefined);
});

test('cross-application bindings refuse before any grants are consulted, including dual-grant users', async () => {
  const reader = { documents: () => { throw new Error('Cross-app grants must not be read'); } } as unknown as GrantReader;
  for (const [application, bound] of [['lms', 'csrm'], ['csrm', 'lms']]) {
    const result = await evaluateFunctionApiGate(reader, { idamboxUser: { documentId: 'dual-grant-person' },
      idamboxClient: { application: bound, clientId: `${bound}-client` } }, { application, operation: 'GET:/api/v1/me/access' });
    assert.deepEqual(result, { ok: false, message: `${application.toUpperCase()} FunctionAPI access is denied.` });
  }
});

test('development bridge needs no bearer, binds each header to its own application and refuses every disallowed runtime', async () => {
  const saved = { ...process.env };
  try {
    for (const [header, application] of [['x-csrm-dev-identity', 'csrm'], ['x-lms-dev-identity', 'lms']] as const) {
      for (const [node, environment, flag, verification, expected] of [
        ['development', 'development', 'true', 'false', true],
        ['production', 'development', 'true', 'false', false],
        ['development', 'production', 'true', 'false', false],
        ['development', 'development', 'false', 'false', false],
        ['development', 'development', 'true', 'true', false],
      ] as const) {
        Object.assign(process.env, { NODE_ENV: node, CSRM_ENVIRONMENT: environment, CSRM_DEV_IDENTITY: flag, IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: verification });
        // A query or header application hint never moves the binding; only the bridge header itself does.
        const ctx = context('', { [header]: active.email!, 'x-idambox-application': application === 'lms' ? 'csrm' : 'lms' });
        ctx.state.idamboxUser = { documentId: 'spoofed' };
        if (expected) assert.equal((await createKeycloakAuthStrategy(host().strapi).authenticate(ctx)).authenticated, true);
        else await assert.rejects(createKeycloakAuthStrategy(host().strapi).authenticate(ctx), CSRM_DENIED);
        assert.deepEqual(ctx.state, expected ? { idamboxUser: { documentId: 'person' }, idamboxClient: { clientId: null, application } } : {});
      }
    }
  } finally { for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]; Object.assign(process.env, saved); }
});

test('development bridge refuses both headers together, unknown people and inactive people for either application', async () => {
  const saved = { ...process.env };
  try {
    Object.assign(process.env, { NODE_ENV: 'development', CSRM_ENVIRONMENT: 'development', CSRM_DEV_IDENTITY: 'true', IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: 'false' });
    const both = context('', { 'x-csrm-dev-identity': active.email!, 'x-lms-dev-identity': active.email! });
    await assert.rejects(createKeycloakAuthStrategy(host().strapi).authenticate(both), CSRM_DENIED);
    assert.deepEqual(both.state, {});
    for (const rows of [[], [{ ...active, accountStatus: 'inactive' }]]) {
      const ctx = context('', { 'x-lms-dev-identity': active.email! });
      ctx.state.route = { config: { policies: [{ name: 'global::idambox-function-api', config: { application: 'lms' } }] } };
      await assert.rejects(createKeycloakAuthStrategy(host(rows).strapi).authenticate(ctx), { message: 'LMS FunctionAPI access is denied.', status: 403 });
      assert.deepEqual(Object.keys(ctx.state), ['route']);
    }
    // An LMS bridge caller is as bound as an LMS token: refused on CSRM before grants are read, and the reverse.
    const reader = { documents: () => { throw new Error('Cross-app grants must not be read'); } } as unknown as GrantReader;
    for (const [header, routeApplication] of [['x-lms-dev-identity', 'csrm'], ['x-csrm-dev-identity', 'lms']] as const) {
      const ctx = context('', { [header]: active.email! });
      assert.equal((await createKeycloakAuthStrategy(host().strapi).authenticate(ctx)).authenticated, true);
      assert.deepEqual(await evaluateFunctionApiGate(reader, ctx.state, { application: routeApplication, operation: 'GET:/api/v1/me/access' }),
        { ok: false, message: `${routeApplication.toUpperCase()} FunctionAPI access is denied.` });
    }
  } finally { for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]; Object.assign(process.env, saved); }
});

test('register selects the named content-API strategy and every served human route selects it', () => {
  const saved = process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION;
  process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = 'false';
  try {
    const registrations: string[] = [];
    registerKeycloakAuthStrategy({ get: () => ({ register: (type: string, strategy: { name: string }) => registrations.push(`${type}:${strategy.name}`) }), log: { warn: () => undefined } } as unknown as Core.Strapi);
    assert.deepEqual(registrations, ['content-api:idambox-keycloak']);
    const root = path.resolve(__dirname, '../../../../..');
    const plan = readFileSync(path.join(root, '.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/02-07-PLAN.md'), 'utf8');
    const routes = plan.match(/<files>(.*?)<\/files>/)![1].split(', ').filter(file => file.includes('/routes/'));
    assert.equal(routes.length, 20);
    let settings = 0;
    for (const file of routes) {
      const source = readFileSync(path.join(root, file), 'utf8');
      assert.equal(source.includes('content-api-token'), false, file);
      settings += (source.match(/strategies: \["idambox-keycloak"\]/g) ?? []).length;
    }
    assert.equal(settings, 131);
    // A route with no `auth` falls back to Strapi's default and never resolves an IdamBox User; every served human route names the strategy.
    const inventory = JSON.parse(readFileSync(path.join(root, 'docs/references/served-operations.json'), 'utf8')) as { served: { method: string; path: string; authStrategies: string[] | null }[] };
    const unbound = inventory.served.filter(route => !route.path.startsWith('/scim/') && route.authStrategies?.join() !== 'idambox-keycloak');
    assert.deepEqual(unbound.map(route => `${route.method} ${route.path}`), []);
    assert.equal(inventory.served.length - inventory.served.filter(route => route.path.startsWith("/scim/")).length, 151);
    // Operator-approved with 02-07: CSRM's request service calls the request core router, so all five of its actions select the strategy.
    const coreRouter = readFileSync(path.join(root, 'apps/backend/src/api/csrm-assessment-request/routes/csrm-assessment-request.ts'), 'utf8');
    assert.match(coreRouter, /const keycloakAuth = \{ strategies: \['idambox-keycloak'\] \}/);
    assert.equal((coreRouter.match(/auth: keycloakAuth/g) ?? []).length, 5);
  } finally { if (saved === undefined) delete process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION; else process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = saved; }
});
