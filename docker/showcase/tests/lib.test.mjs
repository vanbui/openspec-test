// node --test docker/showcase/tests/lib.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { assertResettable, assertSettings, composeArgs, parseEnv, parseStackLabels, PROJECT, randomSecret, renderEnv, renderRealm,
  RESET_VOLUMES, topUpEnv, withEnvValue } from '../lib.mjs';

const read = (file) => readFile(new URL(`../../../${file}`, import.meta.url), 'utf8');
const example = await read('docker/showcase/showcase.env.example');
const realm = JSON.parse(await read('docker/keycloak/import/idambox-realm.json'));
const { personas, samplePeople } = JSON.parse(await read('docker/showcase/personas.json'));
const local = () => parseEnv(renderEnv(example));
const realmOptions = () => ({ env: local(), personas, domain: 'idambox.localhost' });

test('the committed example turns nothing on and holds no secret', () => {
  const env = parseEnv(example);
  for (const flag of ['IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION', 'IDAMBOX_KEYCLOAK_PROVISIONING', 'CSRM_AUTH_OIDC_ENABLED', 'LMS_AUTH_OIDC_ENABLED']) {
    assert.equal(env.get(flag), 'false', flag);
  }
  for (const key of ['AUTH_SECRET', 'AUTH_KEYCLOAK_SECRET', 'LMS_AUTH_SECRET', 'LMS_AUTH_KEYCLOAK_SECRET', 'KC_BOOTSTRAP_ADMIN_PASSWORD', 'DEMO_PERSONA_PASSWORD']) {
    assert.equal(env.get(key), 'change-me', key);
  }
  assert.equal(env.get('MIDPOINT_SCIM_TOKEN'), '');
  assert.throws(() => assertSettings(env), /placeholder/);
});

test('generated settings fill every placeholder, turn sign-in on and meet each length rule', () => {
  const text = renderEnv(example);
  const env = parseEnv(text);
  assert.doesNotMatch(text, /=change-me/);
  assert.deepEqual(assertSettings(env), { stack: 'local', domain: 'idambox.localhost' });
  assert.ok(env.get('AUTH_SECRET').length >= 32);
  assert.ok(env.get('APP_KEYS').length >= 32);
  const password = env.get('MIDPOINT_ADMIN_PASSWORD');
  assert.ok(password.length <= 14 && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password));
  assert.notEqual(renderEnv(example), text);
  assert.equal(randomSecret(8).length, 8);
  assert.throws(() => assertSettings(new Map(env).set('IDAMBOX_KEYCLOAK_PROVISIONING', 'false')), /IDAMBOX_KEYCLOAK_PROVISIONING/);
  assert.throws(() => assertSettings(new Map(env).set('AUTH_SECRET', 'short')), /AUTH_SECRET/);
  assert.ok(env.get('LMS_AUTH_SECRET').length >= 32);
  assert.throws(() => assertSettings(new Map(env).set('LMS_AUTH_SECRET', 'short')), /LMS_AUTH_SECRET/);
  assert.match(env.get('STRAPI_ADMIN_PASSWORD'), /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{16,72}$/);
  assert.throws(() => assertSettings(new Map(env).set('STRAPI_ADMIN_PASSWORD', '')), /STRAPI_ADMIN_PASSWORD/);
  assert.ok(env.get('DEMO_PERSONA_PASSWORD').length >= 12);
  assert.throws(() => assertSettings(new Map(env).set('DEMO_PERSONA_PASSWORD', 'elevenchars')), /DEMO_PERSONA_PASSWORD/);
  assert.throws(() => assertSettings(new Map(env).set('LMS_AUTH_OIDC_ENABLED', 'false')), /LMS_AUTH_OIDC_ENABLED/);
});

test('an env file from before LMS gains only what it lacks, and keeps every value it had', () => {
  const current = renderEnv(example);
  assert.equal(topUpEnv(example, current), null);
  const before = current.split('\n').filter(line => !/^(LMS_|IDAMBOX_SEED_LMS=)/.test(line)).join('\n');
  assert.throws(() => assertSettings(parseEnv(before)), /LMS_AUTH_OIDC_ENABLED/);
  const after = parseEnv(topUpEnv(example, before));
  for (const [key, value] of parseEnv(before)) assert.equal(after.get(key), value, key);
  assert.deepEqual(assertSettings(after), { stack: 'local', domain: 'idambox.localhost' });
  assert.equal(after.get('LMS_AUTH_OIDC_ENABLED'), 'true');
  assert.notEqual(after.get('LMS_AUTH_KEYCLOAK_SECRET'), 'change-me');
});

test('a stack and its domain must agree', () => {
  assert.throws(() => assertSettings(new Map(local()).set('IDAMBOX_STACK', 'production')), /IDAMBOX_STACK/);
  assert.throws(() => assertSettings(new Map(local()).delete('IDAMBOX_STACK') && new Map()), /IDAMBOX_STACK/);
  assert.throws(() => assertSettings(new Map(local()).set('IDAMBOX_DOMAIN', 'bproton.com')), /IDAMBOX_DOMAIN/);
  assert.throws(() => assertSettings(new Map(local()).set('IDAMBOX_STACK', 'demo')), /IDAMBOX_DOMAIN/);
});

test('a value is replaced literally, and an unknown key is refused', () => {
  assert.match(withEnvValue('A=1\nMIDPOINT_SCIM_TOKEN=\nB=2\n', 'MIDPOINT_SCIM_TOKEN', 'x$&y'), /^MIDPOINT_SCIM_TOKEN=x\$&y$/m);
  assert.throws(() => withEnvValue('A=1\n', 'MIDPOINT_SCIM_TOKEN', 'x'), /not in the env file/);
});

test('the rendered realm carries the stack, not the committed local values', () => {
  const options = realmOptions();
  const text = renderRealm(realm, options);
  const rendered = JSON.parse(text);
  assert.doesNotMatch(text, /-local-secret|http:\/\/|localhost:\d/);
  assert.deepEqual(rendered.clients.map(client => client.clientId), ['idambox-csrm', 'idambox-lms', 'idambox-strapi-admin']);
  const [csrm, lms] = rendered.clients;
  assert.deepEqual(lms.redirectUris, ['https://lms.idambox.localhost/api/auth/callback/keycloak']);
  assert.deepEqual(lms.webOrigins, ['https://lms.idambox.localhost']);
  assert.equal(lms.attributes['post.logout.redirect.uris'], 'https://lms.idambox.localhost');
  assert.equal(lms.protocolMappers[0].config['included.client.audience'], 'idambox-lms');
  assert.notEqual(lms.secret, csrm.secret);
  assert.deepEqual(csrm.redirectUris, ['https://csrm.idambox.localhost/api/auth/callback/keycloak']);
  assert.deepEqual(csrm.webOrigins, ['https://csrm.idambox.localhost']);
  assert.equal(csrm.attributes['post.logout.redirect.uris'], 'https://csrm.idambox.localhost');
  assert.equal(csrm.attributes['pkce.code.challenge.method'], 'S256');
  // Lockout and the password policy come from the committed realm, so no stack runs without them (platform 03-CONTEXT D-13).
  assert.equal(rendered.bruteForceProtected, true);
  assert.equal(rendered.permanentLockout, false);
  assert.match(rendered.passwordPolicy, /length\(12\)/);
  // Keycloak 26.8 refuses an admin API call whose token lacks this scope.
  assert.ok(rendered.clients[2].defaultClientScopes.includes('kc-admin-api'));
  assert.deepEqual(rendered.users.map(user => user.username),
    ['jane.doe', 'bob.doe', 'sam.reyes', 'dana.ortiz', 'service-account-idambox-strapi-admin']);
  for (const user of rendered.users.slice(0, 4)) {
    assert.deepEqual(user.requiredActions, []);
    assert.equal(user.credentials[0].temporary, false);
    assert.equal(user.credentials[0].value, options.env.get('DEMO_PERSONA_PASSWORD'));
  }
});

test('the seeded sample people sign in with the persona password, under their committed realm ids', () => {
  const env = local();
  assert.equal(env.get('IDAMBOX_SEED_LMS'), 'true');
  assert.equal(env.get('IDAMBOX_SEED_CSRM_UAT'), 'true');
  const rendered = JSON.parse(renderRealm(realm, { env, personas, samplePeople, domain: 'idambox.localhost' }));
  assert.deepEqual(rendered.users.map(user => user.username), ['jane.doe', 'bob.doe', 'sam.reyes', 'dana.ortiz', 'riley.chen',
    'lms.student.one', 'lms.student.two', 'lms.tutor', 'lms.tutor.analyst', 'service-account-idambox-strapi-admin']);
  for (const user of rendered.users.slice(4, 9)) {
    const committed = realm.users.find(candidate => candidate.username === user.username);
    assert.deepEqual([user.id, user.email, user.firstName, user.lastName], [committed.id, committed.email, committed.firstName, committed.lastName]);
    assert.deepEqual(user.credentials, [{ type: 'password', value: env.get('DEMO_PERSONA_PASSWORD'), temporary: false }]);
    assert.deepEqual(user.requiredActions, []);
  }
});

test('a sample person whose seed is off gets no Keycloak account', () => {
  const usernames = env => JSON.parse(renderRealm(realm, { env, personas, samplePeople, domain: 'idambox.localhost' })).users.map(user => user.username);
  const noLms = local().set('IDAMBOX_SEED_LMS', 'false');
  assert.deepEqual(usernames(noLms), ['jane.doe', 'bob.doe', 'sam.reyes', 'dana.ortiz', 'riley.chen', 'service-account-idambox-strapi-admin']);
  const noCsrmUat = local().set('IDAMBOX_SEED_CSRM_UAT', 'false');
  assert.ok(!usernames(noCsrmUat).includes('riley.chen'));
  assert.throws(() => renderRealm(realm, { env: local(), personas, samplePeople: [{ username: 'nobody', seed: 'lms' }], domain: 'idambox.localhost' }), /no sample person nobody/);
  assert.throws(() => renderRealm(realm, { env: local(), personas, samplePeople: [{ username: 'lms.tutor', seed: 'other' }], domain: 'idambox.localhost' }), /unknown seed/);
});

test('the committed fixtures carry hashes, because the policy refuses their short passwords', () => {
  for (const user of realm.users.filter(candidate => !candidate.serviceAccountClientId)) {
    assert.deepEqual(Object.keys(user.credentials[0]).sort(), ['credentialData', 'secretData', 'type'], user.username);
  }
});

test('rendering stops on a committed local value or a missing secret', () => {
  const stale = { ...realm, displayName: 'http://localhost:3000' };
  assert.throws(() => renderRealm(stale, realmOptions()), /local value/);
  const smuggled = { ...realm, smtpServer: { password: 'idambox-csrm-local-secret' } };
  assert.throws(() => renderRealm(smuggled, realmOptions()), /local value/);
  const env = local();
  env.delete('DEMO_PERSONA_PASSWORD');
  assert.throws(() => renderRealm(realm, { env, personas, domain: 'idambox.localhost' }), /secrets/);
});

test('personas match the seeded people, and each has a fixed subject', () => {
  assert.equal(new Set(personas.map(persona => persona.keycloakId)).size, personas.length);
  assert.ok(personas.some(persona => persona.roles.includes('Security Analyst')));
  assert.equal(personas.filter(persona => persona.roles.length === 0).length, 2, 'two Requestors, for Access refused');
});

const resettable = (change = {}) => ({ env: local(), project: PROJECT, dockerHost: undefined, dockerContext: 'desktop-linux',
  containerStacks: ['local', 'local'], ...change });

test('a reset runs only on a stack that says it is one, on this machine', () => {
  assert.equal(assertResettable(resettable()), 'local');
  assert.equal(assertResettable(resettable({ dockerContext: 'default', containerStacks: [] })), 'local');
  for (const [change, message] of [
    [{ project: 'iam' }, /project iam/],
    [{ dockerHost: 'tcp://prod.example.com:2376' }, /DOCKER_HOST/],
    [{ dockerContext: 'production' }, /remote Docker context/],
    [{ containerStacks: ['local', ''] }, /another stack/],
    [{ containerStacks: ['demo'] }, /another stack/],
    [{ env: new Map(local()).set('IDAMBOX_STACK', 'production') }, /IDAMBOX_STACK/],
    [{ env: new Map(local()).set('IDAMBOX_DOMAIN', 'csrm.bproton.com') }, /IDAMBOX_DOMAIN/],
  ]) assert.throws(() => assertResettable(resettable(change)), message);
});

test('bootstrap makes the Strapi administrator before anything else, with the password on stdin', async () => {
  const script = await read('docker/showcase/showcase.mjs');
  const bootstrap = script.slice(script.indexOf('async function bootstrap()'));
  assert.ok(bootstrap.indexOf("'strapi-admin'") > 0 && bootstrap.indexOf("'strapi-admin'") < bootstrap.indexOf("'personas'"));
  assert.match(bootstrap, /input: `\$\{env\.get\('STRAPI_ADMIN_PASSWORD'\)\}/);
  for (const file of ['docker/docker-compose.yaml', 'docker/docker-compose.local.yaml', 'docker/docker-compose.demo.yaml']) {
    assert.doesNotMatch(await read(file), /STRAPI_ADMIN_PASSWORD/);
  }
});

test('the stack check needs containers that all say so', () => {
  assert.throws(() => assertResettable(resettable({ containerStacks: [], requireContainers: true })), /no containers/);
  assert.deepEqual(parseStackLabels(''), []);
  assert.deepEqual(parseStackLabels('local\r\nlocal\r\n'), ['local', 'local']);
  for (const output of ['\n', 'local\n\n', '\nlocal\n']) {
    assert.throws(() => assertResettable(resettable({ containerStacks: parseStackLabels(output), requireContainers: true })), /no containers|another stack/);
  }
});

test('a reset names no volume outside the stack, and keeps signatures and the edge root', () => {
  assert.ok(RESET_VOLUMES.includes('backend_attachments'));
  for (const kept of ['clamav-db', 'edge_data', 'edge_trust']) assert.ok(!RESET_VOLUMES.includes(kept), kept);
});

test('the overlay publishes only the edge, on loopback, and sets no sign-in flag itself', async () => {
  const overlay = await read('docker/docker-compose.local.yaml');
  assert.deepEqual([...overlay.matchAll(/^\s+- "(\d[^"]*:\d+)"$/gm)].map(([, port]) => port), ['127.0.0.1:443:443']);
  assert.doesNotMatch(overlay, /host\.docker\.internal/);
  assert.doesNotMatch(overlay, /IDAMBOX_KEYCLOAK_(PROVISIONING|TOKEN_VERIFICATION)|(CSRM|LMS)_AUTH_OIDC_ENABLED/);
  assert.doesNotMatch(overlay, /(CSRM|LMS)_DEV_IDENTITY|-local-secret|start-dev/);
  // Each web application's tokens are accepted for that application only.
  assert.ok(overlay.includes(`KEYCLOAK_TOKEN_CLIENT_APPLICATIONS: '{"idambox-csrm":"csrm","idambox-lms":"lms"}'`));
  assert.match(overlay, /- lms\.\$\{IDAMBOX_DOMAIN:-\}/);
  // Auth.js takes the public origin from AUTH_URL alone; LMS refuses one that differs from LMS_AUTH_URL.
  assert.match(overlay, /LMS_AUTH_URL: (https:\/\/lms\.\$\{IDAMBOX_DOMAIN:-\})\n(?:\s+#.*\n)*\s+AUTH_URL: \1\n/);
  assert.match(overlay, /IDAMBOX_SCIM_URL/);
});

test('the compose command is pinned to the showcase project and its own env file', () => {
  const args = composeArgs();
  assert.equal(args[args.indexOf('-p') + 1], PROJECT);
  assert.equal(args[args.indexOf('--env-file') + 1], 'docker/.env.showcase');
});

test('the backend image owns its attachments directory, so a new volume inherits it', async () => {
  assert.match(await read('docker/idambox-backend/Dockerfile'), /mkdir -p [^\n]*\/deploy\/\.tmp\/attachments/);
});

test('midPoint renders with the checkout\'s renderer, so objects and renderer cannot drift apart', async () => {
  const compose = await read('docker/docker-compose.yaml');
  assert.equal(compose.match(/\.\/midpoint\/render\.sh:\/opt\/midpoint\/bin\/idambox-render\.sh:ro/g)?.length, 2);
});
