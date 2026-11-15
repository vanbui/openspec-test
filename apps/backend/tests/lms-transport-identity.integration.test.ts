import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApplicationAccessTokenVerifier } from '../src/keycloak/access-token-verifier';
import { keycloakSubjects, startAuthorizationHttpHarness } from './helpers/strapi-http-harness';

// Runtime evidence: the orchestrator runs this mounted HTTP test on disposable Strapi.
test('one bearer authenticates both applications; cross-app, source, duplicate and inactive identities refuse over HTTP', async () => {
  const saved = { ...process.env };
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const issuer = 'https://identity.example.test/realms/idambox';
  const verify = createApplicationAccessTokenVerifier({ issuer, clientId: 'csrm-client', clientIds: ['csrm-client', 'lms-client'],
    clientApplications: { 'csrm-client': 'csrm', 'lms-client': 'lms' }, requestTimeoutMs: 1000 },
  createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: 'test', alg: 'RS256' }] }));
  process.env.IDAMBOX_APP_LMS_ENABLED = 'true';
  const h = await startAuthorizationHttpHarness({ verifyAccessToken: verify });
  let ambiguous = false;
  try {
    await h.withBackendFixture(async backend => {
      const apps = await backend.documents('api::application.application').findMany({ filters: { slug: 'lms' } });
      const app = apps[0] ?? await backend.documents('api::application.application').create({ data: { name: 'Learning test', slug: 'lms', applicationStatus: 'active' } });
      const operation = await backend.documents('api::function-api.function-api').create({ data: { name: 'Learning access test', url: 'GET:/api/v1/me/access' } });
      const fn = await backend.documents('api::function.function').create({ data: { name: 'Learning access test', application: app.documentId, functionApis: [operation.documentId] } });
      const role = await backend.documents('api::role.role').create({ data: { name: 'Learning test', application: app.documentId, birthright: false, functions: [fn.documentId] } });
      const person = await backend.documents('api::idambox-user.idambox-user').findOne({ documentId: h.users.analyst, populate: { roles: true } });
      assert.ok(person);
      await backend.documents('api::idambox-user.idambox-user').update({ documentId: person.documentId, data: { roles: [...(person.roles ?? []).map(row => row.documentId), role.documentId] } });
      // Model an ambiguous lookup at the document-service seam; no schema constraint is removed.
      backend.documents.use(async (ctx, next) => {
        const rows = await next();
        if (ambiguous && ctx.uid === 'api::idambox-user.idambox-user' && ctx.action === 'findMany'
          && JSON.stringify(ctx.params.filters).includes(keycloakSubjects.analyst) && Array.isArray(rows)) return [...rows, ...rows];
        return rows;
      });
    });
    const sign = (application: string, extra: Record<string, unknown> = {}) => new SignJWT({
      iss: issuer, aud: ['csrm-client', 'lms-client'], azp: `${application}-client`, typ: 'Bearer', sub: keycloakSubjects.analyst,
      exp: Math.floor(Date.now() / 1000) + 300, ...extra,
    }).setProtectedHeader({ alg: 'RS256', kid: 'test' }).sign(privateKey);
    const csrm = await sign('csrm'), lms = await sign('lms');
    const call = (token: string, application = 'csrm') => h.request({ path: `/api/v1/me/access?application=${application}`,
      omitApiToken: true, init: { headers: { Authorization: `Bearer ${token}`, 'x-idambox-application': application } } });
    assert.equal((await call(csrm)).status, 200);
    assert.equal((await call(lms, 'lms')).status, 200, 'same person has grants in both apps');
    assert.equal((await call(csrm, 'lms')).status, 403);
    assert.equal((await call(lms)).status, 403);
    assert.equal((await h.request({ path: '/api/v1/risks', omitApiToken: true, init: { headers: { Authorization: `Bearer ${lms}` } } })).status, 403);
    for (const token of ['scim-source-token', await sign('csrm', { sub: 'unknown' }), await sign('csrm', { exp: 1 }), await sign('csrm', { azp: 'unknown' })]) {
      assert.equal((await call(token)).status, 403);
    }
    assert.equal((await h.request({ path: '/api/v1/me/access', omitApiToken: true })).status, 401);
    ambiguous = true;
    assert.equal((await call(csrm)).status, 403, 'two active subject matches cannot authenticate');
    ambiguous = false;
    await h.setUserAccountStatusFixture(h.users.analyst, 'inactive');
    assert.equal((await call(csrm)).status, 403);
    assert.equal((await call(lms, 'lms')).status, 403);
    await h.setUserAccountStatusFixture(h.users.analyst, 'active');
    assert.equal((await call(csrm)).status, 200);
  } finally {
    await h.close();
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});
