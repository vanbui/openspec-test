// Static guardrails for the production images and the base Compose file. No Docker needed:
//   node --test docker/tests/images.test.mjs
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

// The block of one service in the compose file, up to the next two-space service key.
function service(compose, name) {
  const match = compose.match(new RegExp(`^  ${name}:\\n((?:(?:    .*|\\s*)\\n)+)`, 'm'));
  assert.ok(match, `${name} is in the compose file`);
  return match[1];
}

// What a plain `docker compose up` starts. A service added to the file belongs behind a profile.
const infrastructure = ['keycloak', 'clamav', 'midpoint_data', 'midpoint_init', 'midpoint_server', 'mailpit'];
const optIn = ['iam_pg_gate', 'scim_stub'];

const composeFile = await read('docker/docker-compose.yaml');
const serviceBlock = composeFile.slice(composeFile.indexOf('\nservices:\n'), composeFile.indexOf('\nvolumes:\n'));
const appServices = [...serviceBlock.matchAll(/^  ([a-z][a-z_-]*):$/gm)]
  .map(([, name]) => name)
  .filter((name) => !infrastructure.includes(name) && !optIn.includes(name));
const images = [...composeFile.matchAll(/dockerfile: docker\/(idambox-[a-z]+)\/Dockerfile/g)].map(([, image]) => image);

test('every third-party image is pinned by version and digest', async () => {
  const files = ['docker/docker-compose.yaml', 'docker/docker-compose.local.yaml', 'docker/docker-compose.demo.yaml'];
  const built = /^(idambox-(backend|csrm|lms):local|idambox\/midpoint:\S+|\$\{IDAMBOX_REGISTRY:\?\}\/\S+)$/;
  for (const file of files) {
    for (const [, image] of (await read(file)).matchAll(/^    image: (\S+)$/gm)) {
      if (!built.test(image)) assert.match(image, /^[a-z.\/]+:v?\d[^@]*@sha256:[0-9a-f]{64}$/, `${file}: ${image}`);
    }
  }
  for (const [, image] of (await read('docker/midpoint/Dockerfile')).matchAll(/^FROM (\S+)/gm)) assert.match(image, /@sha256:[0-9a-f]{64}$/, image);
});

test('workflows run actions pinned by commit, with read-only rights', async () => {
  const workflows = (await readdir(new URL('../../.github/workflows/', import.meta.url))).map((name) => `.github/workflows/${name}`);
  for (const file of [...workflows, '.github/actions/setup/action.yml']) {
    const text = await read(file);
    for (const [, action] of text.matchAll(/uses: (\S+)/g)) {
      if (!action.startsWith('./')) assert.match(action, /@[0-9a-f]{40}$/, `${file}: ${action}`);
    }
    if (workflows.includes(file)) assert.match(text, /^permissions:\n  contents: read\n/m, file);
    assert.doesNotMatch(text, /: write\b|write-all/, file);
  }
});

test('the compose file names the application services and images', () => {
  for (const name of ['backend_data', 'idambox-backend', 'idambox-csrm', 'idambox-lms']) assert.ok(appServices.includes(name), name);
  assert.deepEqual(images, ['idambox-backend', 'idambox-csrm', 'idambox-lms']);
});

test('the application services stay out of a plain docker compose up', async () => {
  const compose = await read('docker/docker-compose.yaml');
  for (const name of appServices) assert.match(service(compose, name), /profiles: \["apps"\]/, name);
});

test('every service in the compose file today keeps working without the new values', async () => {
  const compose = await read('docker/docker-compose.yaml');
  // Compose interpolates the whole file before profiles, so `:?` here would stop infrastructure-only use.
  for (const name of appServices) assert.doesNotMatch(service(compose, name), /\$\{[A-Z_]+:\?/, name);
});

test('the backend image refuses every empty secret that the compose file passes it', async () => {
  const compose = await read('docker/docker-compose.yaml');
  const entrypoint = await read('docker/idambox-backend/entrypoint.sh');
  const list = entrypoint.match(/^for name in (.+); do$/m)[1].split(' ');
  for (const name of ['APP_KEYS', 'API_TOKEN_SALT', 'ADMIN_JWT_SECRET', 'TRANSFER_TOKEN_SALT', 'JWT_SECRET', 'ENCRYPTION_KEY']) {
    assert.ok(list.includes(name), name);
    assert.match(service(compose, 'idambox-backend'), new RegExp(`${name}: \\$\\{${name}:-\\}`), name);
  }
});

test('the base file leaves Keycloak flags off and the development bridge disabled', async () => {
  const compose = await read('docker/docker-compose.yaml');
  const backend = service(compose, 'idambox-backend');
  const web = service(compose, 'idambox-csrm');
  assert.match(backend, /IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: \$\{IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION:-false\}/);
  assert.match(backend, /IDAMBOX_KEYCLOAK_PROVISIONING: \$\{IDAMBOX_KEYCLOAK_PROVISIONING:-false\}/);
  assert.match(web, /CSRM_AUTH_OIDC_ENABLED: \$\{CSRM_AUTH_OIDC_ENABLED:-false\}/);
  assert.match(backend, /CSRM_DEV_IDENTITY: "false"/);
  assert.match(web, /CSRM_DEV_IDENTITY: "false"/);
  assert.match(backend, /CSRM_ENVIRONMENT: production/);
  const lms = service(compose, 'idambox-lms');
  assert.match(lms, /LMS_AUTH_OIDC_ENABLED: \$\{LMS_AUTH_OIDC_ENABLED:-false\}/);
  assert.match(lms, /LMS_DEV_IDENTITY: "false"/);
});

test('backend secrets are placeholders in the committed example', async () => {
  const example = await read('docker/.env.example');
  for (const key of ['BACKEND_DB_PASSWORD', 'LMS_PUBLIC_RATE_LIMIT_SECRET', 'APP_KEYS', 'API_TOKEN_SALT', 'ADMIN_JWT_SECRET', 'TRANSFER_TOKEN_SALT', 'JWT_SECRET', 'ENCRYPTION_KEY']) {
    assert.match(example, new RegExp(`^${key}=change-me$`, 'm'), key);
  }
});

for (const image of images) {
  test(`${image} is a pinned, non-root, production image`, async () => {
    const dockerfile = await read(`docker/${image}/Dockerfile`);
    const froms = [...dockerfile.matchAll(/^FROM (\S+)/gm)].map(([, from]) => from).filter((from) => !['base', 'prune', 'build'].includes(from));
    assert.ok(froms.length > 0);
    for (const from of froms) assert.match(from, /^node:\d+\.\d+\.\d+-bookworm-slim@sha256:[0-9a-f]{64}$/);
    const runtime = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));
    assert.match(runtime, /^ENV NODE_ENV=production$/m);
    assert.match(runtime, /^USER node$/m);
  });
}

test('standalone output is opt-in, so next start keeps working', async () => {
  const config = await read('apps/csrm/next.config.ts');
  assert.match(config, /process\.env\.CSRM_NEXT_OUTPUT === 'standalone' \? \{ output: 'standalone'/);
  assert.match(await read('docker/idambox-csrm/Dockerfile'), /^ENV CSRM_NEXT_OUTPUT=standalone$/m);
  assert.match(await read('apps/lms/next.config.ts'), /process\.env\.LMS_NEXT_OUTPUT === 'standalone' \? \{ output: 'standalone'/);
  assert.match(await read('docker/idambox-lms/Dockerfile'), /^ENV LMS_NEXT_OUTPUT=standalone$/m);
});

test('the build context keeps out secrets, dependencies and history', async () => {
  const ignore = (await read('.dockerignore')).split(/\r?\n/);
  for (const entry of ['**/.env', '**/.env.*', '**/.npmrc', '**/*.db', '**/*.sqlite', '**/node_modules', 'apps/backend/public/uploads', '.git', '.claude']) {
    assert.ok(ignore.includes(entry), entry);
  }
});
