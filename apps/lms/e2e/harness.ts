import { randomUUID, randomBytes, createHash, generateKeyPairSync, sign } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { mkdirSync, realpathSync, lstatSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { actors } from '../src/lib/testing/actors';

/** Config-time only: all transient evidence and generated credentials remain ignored. */
export function isolatedAuthEnvironment(appRoot: string, temporaryRoot: string, mode: 'oidc' | 'development') {
  const parent = join(temporaryRoot, 'csrm-playwright-e2e');
  const root = join(parent, `lms-${randomUUID()}`);
  for (const path of [appRoot, join(appRoot, '.tmp'), temporaryRoot, parent, root]) {
    mkdirSync(path, { recursive: true });
    if (lstatSync(path).isSymbolicLink() || realpathSync(path) !== resolve(path)) throw new Error('Unsafe LMS test runtime.');
  }
  const nonce = randomUUID();
  const file = join(root, 'attestation.json');
  const refresh = () => writeFileSync(file, JSON.stringify({ nonce, createdAt: new Date().toISOString() }), { mode: 0o600 });
  refresh();
  const timer = setInterval(refresh, 5 * 60 * 1000); timer.unref();
  const secret = randomBytes(48).toString('base64url');
  const clientSecret = randomBytes(32).toString('base64url');
  return {
    LMS_AUTH_OIDC_ENABLED: String(mode === 'oidc'), LMS_DEV_IDENTITY: String(mode === 'development'), LMS_ENVIRONMENT: 'development',
    LMS_AUTH_URL: 'http://localhost:3001', LMS_AUTH_KEYCLOAK_ID: 'idambox-lms', LMS_AUTH_KEYCLOAK_ISSUER: 'http://127.0.0.1:3901/realm',
    LMS_AUTH_SECRET: secret, LMS_AUTH_KEYCLOAK_SECRET: clientSecret,
    CSRM_E2E_RUNTIME_ROOT: root, CSRM_E2E_RUNTIME_ATTESTATION_PATH: file, CSRM_E2E_RUNTIME_NONCE: nonce,
  };
}

type Code = { nonce: string; challenge: string; actor: string; redirectUri: string };

/** Local protocol fixture, owned by the runner; never contacts a realm or shared backend. */
export async function startProtocolFixture(clientSecret: string): Promise<{ close: () => Promise<void>; server: Server }> {
  const issuer = 'http://127.0.0.1:3901/realm';
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'lms-isolated', use: 'sig', alg: 'RS256' };
  const codes = new Map<string, Code>();
  const accessTokens = new Map<string, string>();
  const refreshes = new Map<string, string>();
  let rejectRefresh = false;
  const jwt = (claims: Record<string, unknown>) => {
    const head = Buffer.from(JSON.stringify({ alg: 'RS256', kid: jwk.kid })).toString('base64url');
    const body = Buffer.from(JSON.stringify({ iss: issuer, aud: 'idambox-lms', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 300, ...claims })).toString('base64url');
    const content = `${head}.${body}`;
    return `${content}.${sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url')}`;
  };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', issuer);
    response.setHeader('Cache-Control', 'no-store');
    const json = (body: unknown, status = 200) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(body)); };
    if (url.pathname === '/health') return json({ ready: true });
    if (url.pathname.endsWith('/.well-known/openid-configuration')) return json({ issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/protocol/openid-connect/token`, jwks_uri: `${issuer}/jwks`, end_session_endpoint: `${issuer}/protocol/openid-connect/logout`, userinfo_endpoint: `${issuer}/protocol/openid-connect/userinfo`, response_types_supported: ['code'], subject_types_supported: ['public'], id_token_signing_alg_values_supported: ['RS256'], token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'], code_challenge_methods_supported: ['S256'] });
    if (url.pathname === '/realm/jwks') return json({ keys: [jwk] });
    if (url.pathname === '/control/refresh' && request.method === 'POST') { rejectRefresh = url.searchParams.get('fail') === 'yes'; return json({ ready: true }); }
    // Stands in for the API's token validation: only access tokens this fixture issued to the LMS client resolve.
    if (url.pathname === '/control/introspect' && request.method === 'POST') {
      let raw = ''; for await (const chunk of request) { raw += chunk; if (raw.length > 8192) { json({}, 413); return; } }
      const actor = accessTokens.get(raw);
      return json(actor ? { active: true, actor, aud: 'idambox-lms' } : { active: false });
    }
    // A correctly signed token for another application's client; it is never registered as an LMS access token.
    if (url.pathname === '/control/foreign-token' && request.method === 'POST') {
      const actor = actors.find((value) => value.id === url.searchParams.get('actor'));
      if (!actor) return json({}, 400);
      return json({ accessToken: jwt({ sub: actor.id, jti: randomUUID(), aud: 'idambox-csrm', azp: 'idambox-csrm' }) });
    }
    if (url.pathname === '/realm/authorize') {
      const redirectUri = url.searchParams.get('redirect_uri');
      if (redirectUri !== 'http://localhost:3001/api/auth/callback/keycloak' || url.searchParams.get('client_id') !== 'idambox-lms' || url.searchParams.get('code_challenge_method') !== 'S256') return json({}, 400);
      const actor = actors.find((value) => value.id === url.searchParams.get('actor'));
      if (!actor) {
        response.writeHead(200, { 'content-type': 'text/html' });
        response.end(`<h1>Isolated sign-in fixture</h1>${actors.slice(0, 4).map((person) => { const choice = new URL(url); choice.searchParams.set('actor', person.id); return `<p><a href="${choice.pathname}${choice.search.replaceAll('&', '&amp;')}">${person.name}</a></p>`; }).join('')}`);
        return;
      }
      const code = randomUUID();
      codes.set(code, { actor: actor.id, nonce: url.searchParams.get('nonce') ?? '', challenge: url.searchParams.get('code_challenge') ?? '', redirectUri });
      const callback = new URL(redirectUri); callback.searchParams.set('code', code); const state = url.searchParams.get('state'); if (state !== null) callback.searchParams.set('state', state);
      response.writeHead(302, { location: callback.toString() }); response.end(); return;
    }
    if (url.pathname === '/realm/protocol/openid-connect/token' && request.method === 'POST') {
      let raw = ''; for await (const chunk of request) { raw += chunk; if (raw.length > 8192) { json({}, 413); return; } }
      const form = new URLSearchParams(raw);
      const basic = Buffer.from((request.headers.authorization ?? '').replace(/^Basic /, ''), 'base64').toString();
      if (form.get('client_secret') !== clientSecret && basic !== `idambox-lms:${clientSecret}`) return json({ error: 'invalid_client' }, 401);
      let actorId: string | undefined; let nonce = '';
      if (form.get('grant_type') === 'authorization_code') {
        const code = form.get('code') ?? ''; const saved = codes.get(code); codes.delete(code);
        if (!saved || saved.redirectUri !== form.get('redirect_uri') || createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url') !== saved.challenge) return json({ error: 'invalid_grant' }, 400);
        actorId = saved.actor; nonce = saved.nonce;
      } else if (form.get('grant_type') === 'refresh_token' && !rejectRefresh) {
        const previous = form.get('refresh_token') ?? ''; actorId = refreshes.get(previous); refreshes.delete(previous);
      }
      const actor = actors.find((value) => value.id === actorId);
      if (!actor) return json({ error: 'invalid_grant' }, 400);
      const refresh = randomUUID(); refreshes.set(refresh, actor.id);
      const accessToken = jwt({ sub: actor.id, jti: randomUUID() }); accessTokens.set(accessToken, actor.id);
      return json({ access_token: accessToken, id_token: jwt({ sub: actor.id, name: actor.name, email: actor.email, ...(nonce ? { nonce } : {}) }), refresh_token: refresh, expires_in: 300, token_type: 'Bearer' });
    }
    if (url.pathname === '/realm/protocol/openid-connect/userinfo') {
      // Real Keycloak serves userinfo; answer only for a bearer this fixture issued.
      const actor = actors.find((value) => value.id === accessTokens.get((request.headers.authorization ?? '').replace(/^Bearer /, '')));
      if (!actor) return json({ error: 'invalid_token' }, 401);
      return json({ sub: actor.id, name: actor.name, email: actor.email });
    }
    if (url.pathname === '/realm/protocol/openid-connect/logout') {
      if (url.searchParams.has('id_token_hint') || url.searchParams.get('client_id') !== 'idambox-lms' || url.searchParams.get('post_logout_redirect_uri') !== 'http://localhost:3001') return json({}, 400);
      response.writeHead(302, { location: 'http://localhost:3001/sign-in' }); response.end(); return;
    }
    json({}, 404);
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(3901, '127.0.0.1', resolve); });
  return { server, close: () => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())) };
}

/** Playwright global setup is called only by the orchestrator's explicit auth run. */
export default async function setup() {
  if (process.env.LMS_E2E_AUTH_MODE !== 'oidc') return;
  const fixture = await startProtocolFixture(process.env.LMS_AUTH_KEYCLOAK_SECRET!);
  return fixture.close;
}
