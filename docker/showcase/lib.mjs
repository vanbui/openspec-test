// The showcase's pure logic: settings, secrets, the rendered realm and the reset guard.
// docker/showcase/showcase.mjs does the I/O. Tests: docker/showcase/tests/lib.test.mjs
import { randomBytes } from 'node:crypto';

export const PROJECT = 'idambox-showcase';
export const REALM_NAME = 'idambox';
export const STACK_DOMAINS = Object.freeze({ local: 'idambox.localhost', demo: 'demo.bproton.com' });
/** The services whose data a Demo reset discards. Signatures and the edge's root survive it (D-13). */
export const RESET_VOLUMES = Object.freeze(['keycloak_data', 'midpoint_data', 'midpoint_home', 'backend_data', 'backend_attachments']);
const SIGN_IN_FLAGS = ['IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION', 'IDAMBOX_KEYCLOAK_PROVISIONING', 'CSRM_AUTH_OIDC_ENABLED', 'LMS_AUTH_OIDC_ENABLED'];
export const SECRET_LENGTH = Object.freeze({ AUTH_SECRET: 48, LMS_AUTH_SECRET: 48, APP_KEYS: 48, MIDPOINT_ADMIN_PASSWORD: 14 });
/** Each web application's Keycloak client, the hostname the edge serves it under, and the setting that holds its client secret. */
export const WEB_CLIENTS = Object.freeze({
  'idambox-csrm': { host: 'csrm', secret: 'AUTH_KEYCLOAK_SECRET' },
  'idambox-lms': { host: 'lms', secret: 'LMS_AUTH_KEYCLOAK_SECRET' },
});
export const SCIM_TOKEN = /^idb_scim_v1\.[a-z0-9]{24}\.[A-Za-z0-9_-]{43}$/;

export function parseEnv(text) {
  const values = new Map();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 1) throw new Error('showcase: an env line has no KEY=VALUE form');
    // A single-quoted value is literal, as Compose reads it (the console gate's bcrypt hash has `$` in it).
    const value = line.slice(separator + 1);
    values.set(line.slice(0, separator), /^'[^']*'$/.test(value) ? value.slice(1, -1) : value);
  }
  return values;
}

/** Upper, lower and digit in the first characters, so midPoint's password policy always passes. */
export function randomSecret(length = 32, random = randomBytes) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const body = [...random(length)].map(byte => alphabet[byte % alphabet.length]).join('');
  return `Qz7${body}`.slice(0, length);
}

/** The example with every placeholder filled and sign-in on. Comments and order are kept. */
export function renderEnv(example, random = randomBytes) {
  const lines = example.split(/\r?\n/).map(line => {
    const [key] = line.split('=', 1);
    if (line.endsWith('=change-me')) return `${key}=${randomSecret(SECRET_LENGTH[key], random)}`;
    return SIGN_IN_FLAGS.includes(key) ? `${key}=true` : line;
  });
  return lines.join('\n');
}

/**
 * An env file from before the example gained settings, with the missing ones added: a fresh value for a placeholder,
 * sign-in on. Nothing already in the file changes, so a running stack keeps its secrets. Null when nothing is missing.
 */
export function topUpEnv(example, existing, random = randomBytes) {
  const present = parseEnv(existing);
  const missing = renderEnv(example, random).split(/\r?\n/).filter(line => /^[A-Z][A-Z0-9_]*=/.test(line) && !present.has(line.split('=', 1)[0]));
  if (missing.length === 0) return null;
  return `${existing.replace(/\n*$/, '\n')}\n# Added by the secrets command for settings the example gained.\n${missing.join('\n')}\n`;
}

export function withEnvValue(text, key, value) {
  const line = new RegExp(`^${key}=.*$`, 'm');
  if (!line.test(text)) throw new Error(`showcase: ${key} is not in the env file`);
  return text.replace(line, () => `${key}=${value}`);
}

/** Every value the commands depend on. Names a variable, never a value. */
export function assertSettings(env) {
  const stack = env.get('IDAMBOX_STACK');
  if (!Object.hasOwn(STACK_DOMAINS, stack ?? '')) throw new Error('showcase: IDAMBOX_STACK must be local or demo');
  if (env.get('IDAMBOX_DOMAIN') !== STACK_DOMAINS[stack]) throw new Error(`showcase: IDAMBOX_DOMAIN does not belong to stack ${stack}`);
  for (const [key, value] of env) {
    if (value === 'change-me') throw new Error(`showcase: ${key} still holds its placeholder`);
  }
  for (const key of SIGN_IN_FLAGS) {
    if (env.get(key) !== 'true') throw new Error(`showcase: ${key} must be true`);
  }
  for (const key of ['AUTH_SECRET', 'LMS_AUTH_SECRET']) {
    if ((env.get(key) ?? '').length < 32) throw new Error(`showcase: ${key} needs at least 32 characters`);
  }
  // Strapi's first administrator. Without one, anyone who reaches /admin/register-admin becomes it.
  if ((env.get('STRAPI_ADMIN_PASSWORD') ?? '').length < 16) throw new Error('showcase: STRAPI_ADMIN_PASSWORD needs at least 16 characters; run the secrets command');
  // The realm's password policy applies on import too: a shorter one stops Keycloak from starting.
  if ((env.get('DEMO_PERSONA_PASSWORD') ?? '').length < 12) throw new Error('showcase: DEMO_PERSONA_PASSWORD needs at least 12 characters');
  if (stack === 'demo') assertDemoSettings(env);
  return { stack, domain: env.get('IDAMBOX_DOMAIN') };
}

const DEMO_REQUIRED = ['IDAMBOX_REGISTRY', 'IDAMBOX_IMAGE_TAG', 'IDAMBOX_PRIVATE_S3_BUCKET', 'IDAMBOX_PRIVATE_S3_REGION',
  'IDAMBOX_PRIVATE_S3_KMS_KEY_ID', 'CONSOLE_GATE_USER', 'CONSOLE_GATE_HASH'];
const AI_ROLES = ['ASSESSMENT', 'QUESTIONNAIRE'];

/** What only the Demo environment needs: its images, S3, the console gate and a real AI provider (05-CONTEXT D-05, D-07, D-11). */
function assertDemoSettings(env) {
  for (const key of DEMO_REQUIRED) {
    if (!env.get(key)) throw new Error(`showcase: the Demo environment needs ${key}`);
  }
  if (!/^[0-9a-f]{40}$/.test(env.get('IDAMBOX_IMAGE_TAG'))) throw new Error('showcase: IDAMBOX_IMAGE_TAG must be a full git SHA');
  if (!/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(env.get('CONSOLE_GATE_HASH'))) throw new Error('showcase: CONSOLE_GATE_HASH is not a bcrypt hash');
  if (env.get('CSRM_AI_DATA_CLASSIFICATION_CEILING') !== 'Internal') throw new Error('showcase: the Demo environment\'s AI ceiling must be Internal');
  if (env.get('CSRM_AI_PROVIDER') !== 'openai-compatible') throw new Error('showcase: the Demo environment needs CSRM_AI_PROVIDER=openai-compatible');
  for (const role of AI_ROLES) {
    for (const part of ['BASE_URL', 'API_KEY', 'MODEL']) {
      if (!env.get(`CSRM_AI_${role}_${part}`)) throw new Error(`showcase: the Demo environment needs CSRM_AI_${role}_${part}`);
    }
    if (!env.get(`CSRM_AI_${role}_BASE_URL`).startsWith('https://')) throw new Error(`showcase: CSRM_AI_${role}_BASE_URL must be https`);
  }
}

/** The overlays for a stack: the Demo environment is the local showcase with docker-compose.demo.yaml on top (05-CONTEXT D-01). */
export function composeArgs({ envFile = 'docker/.env.showcase', stack = 'local' } = {}) {
  const overlays = stack === 'demo' ? ['docker/docker-compose.local.yaml', 'docker/docker-compose.demo.yaml'] : ['docker/docker-compose.local.yaml'];
  return ['compose', '-p', PROJECT, '--project-directory', 'docker', '--env-file', envFile,
    '-f', 'docker/docker-compose.yaml', ...overlays.flatMap(file => ['-f', file]), '--profile', 'apps'];
}

const PLAIN_VALUE = /^[A-Za-z0-9_.\/:@+,=-]*$/;

/**
 * The Demo environment's env file, from the committed example and the parameters read from SSM (EDGE-04). Each
 * parameter's last path segment is its key. Sign-in is on, the stack is demo, and the SCIM token bootstrap wrote
 * last time is kept. A value with other characters is single-quoted, so Compose reads it literally.
 */
export function renderDemoEnv(example, { parameters, imageTag, previous = new Map() }) {
  const values = new Map([...parseEnv(example)].map(([key, value]) => [key, SIGN_IN_FLAGS.includes(key) ? 'true' : value]));
  values.set('IDAMBOX_STACK', 'demo').set('IDAMBOX_DOMAIN', STACK_DOMAINS.demo).set('IDAMBOX_IMAGE_TAG', imageTag);
  for (const [name, value] of parameters) {
    const key = name.split('/').at(-1);
    if (!/^[A-Z][A-Z0-9_]*$/.test(key)) throw new Error('showcase: a Demo parameter has no env name');
    values.set(key, value);
  }
  if (previous.get('MIDPOINT_SCIM_TOKEN')) values.set('MIDPOINT_SCIM_TOKEN', previous.get('MIDPOINT_SCIM_TOKEN'));
  // The gate's password stays in SSM; Caddy needs only its hash.
  values.delete('CONSOLE_GATE_PASSWORD');
  const lines = [...values].map(([key, value]) => {
    if (/['\r\n]/.test(value)) throw new Error(`showcase: ${key} holds a character the env file cannot carry`);
    return `${key}=${PLAIN_VALUE.test(value) ? value : `'${value}'`}`;
  });
  const text = `# Rendered at deploy time from SSM Parameter Store; never edit by hand.\n${lines.join('\n')}\n`;
  assertSettings(parseEnv(text));
  return text;
}

/** Which seed creates each sample person's IdamBox User; a person whose seed is off gets no Keycloak account. */
export const SAMPLE_PEOPLE_SEEDS = Object.freeze({
  csrm: env => env.get('IDAMBOX_SEED_CSRM') === 'true' && env.get('IDAMBOX_SEED_CSRM_UAT') === 'true',
  lms: env => env.get('IDAMBOX_SEED_LMS') === 'true',
});

/**
 * The seeded sample people (personas.json samplePeople) whose seed is on, as the committed realm names them: the same
 * fixed id, username, email and names, so provisioning adopts each by email when the seed creates its IdamBox User.
 * Only those fields are copied; the local password never is.
 */
export function samplePeopleFor(realm, { env, samplePeople = [] }) {
  return samplePeople.filter(({ seed }) => {
    if (!Object.hasOwn(SAMPLE_PEOPLE_SEEDS, seed)) throw new Error(`showcase: a sample person names an unknown seed ${seed}`);
    return SAMPLE_PEOPLE_SEEDS[seed](env);
  }).map(({ username }) => {
    const user = realm.users.find(candidate => candidate.username === username && !candidate.serviceAccountClientId);
    if (!user?.id || !user.email) throw new Error(`showcase: the committed realm has no sample person ${username}`);
    return { keycloakId: user.id, username: user.username, email: user.email, firstName: user.firstName, lastName: user.lastName };
  });
}

/**
 * The committed realm with the stack's people, secrets and addresses. It stops rather than let a committed
 * local value through, so this is the one route into a realm that is not a developer's own (EDGE-05). The Demo
 * personas and the seeded sample people all sign in with DEMO_PERSONA_PASSWORD.
 */
export function renderRealm(realm, { env, personas, samplePeople = [], domain }) {
  const secrets = { ...Object.fromEntries(Object.entries(WEB_CLIENTS).map(([clientId, { secret }]) => [clientId, env.get(secret)])),
    'idambox-strapi-admin': env.get('KEYCLOAK_ADMIN_CLIENT_SECRET') };
  const password = env.get('DEMO_PERSONA_PASSWORD');
  if (!password || Object.values(secrets).some(secret => !secret)) throw new Error('showcase: the realm needs its secrets');
  const clients = realm.clients.filter(client => Object.hasOwn(secrets, client.clientId)).map(client => {
    const rendered = { ...client, secret: secrets[client.clientId], description: `${client.clientId} for the ${domain} stack.` };
    if (!Object.hasOwn(WEB_CLIENTS, client.clientId)) return rendered;
    const origin = `https://${WEB_CLIENTS[client.clientId].host}.${domain}`;
    return { ...rendered, redirectUris: [`${origin}/api/auth/callback/keycloak`], webOrigins: [origin],
      attributes: { ...client.attributes, 'post.logout.redirect.uris': origin } };
  });
  const services = realm.users.filter(user => user.serviceAccountClientId);
  const people = [...personas, ...samplePeopleFor(realm, { env, samplePeople })].map(({ keycloakId, username, email, firstName, lastName }) => ({
    id: keycloakId, username, email, firstName, lastName, emailVerified: true, enabled: true, requiredActions: [],
    credentials: [{ type: 'password', value: password, temporary: false }],
  }));
  const rendered = { ...realm, clients, users: [...people, ...services] };
  const text = JSON.stringify(rendered, null, 2);
  if (/-local-secret|http:\/\/|localhost:\d/.test(text)) throw new Error('showcase: a local value reached the rendered realm');
  return text;
}

/** One entry per container, keeping the empty label of a container that has none. */
export function parseStackLabels(output) {
  const text = output.replace(/\r?\n$/, '');
  return text === '' ? [] : text.split(/\r?\n/);
}

/**
 * D-12. A Demo reset discards everything, so each fact must agree before anything is touched: the settings name
 * this stack, Docker is this machine's, and the running containers say the same stack.
 */
export function assertResettable({ env, project, dockerHost, dockerContext, containerStacks, requireContainers = false }) {
  const { stack } = assertSettings(env);
  if (project !== PROJECT) throw new Error(`showcase: refusing to reset project ${project}`);
  if (dockerHost) throw new Error('showcase: refusing to reset through DOCKER_HOST');
  if (!['default', 'desktop-linux'].includes(dockerContext)) throw new Error('showcase: refusing to reset a remote Docker context');
  if (requireContainers && containerStacks.length === 0) throw new Error('showcase: refusing to reset with no containers to confirm the stack; run up first');
  const other = containerStacks.find(label => label !== stack);
  if (other !== undefined) throw new Error('showcase: refusing to reset containers that belong to another stack');
  return stack;
}
