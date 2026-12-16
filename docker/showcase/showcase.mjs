#!/usr/bin/env node
// The local showcase's commands, run from anywhere in the repository:
//
//   node docker/showcase/showcase.mjs secrets [--force]   generate docker/.env.showcase
//   node docker/showcase/showcase.mjs up                  start every component
//   node docker/showcase/showcase.mjs bootstrap           make it known-good; safe to repeat
//   node docker/showcase/showcase.mjs reset               Demo reset, then bootstrap
//   node docker/showcase/showcase.mjs verify              sign each persona in through a browser
//   node docker/showcase/showcase.mjs scenarios [args]    the Showcase scenarios; --headed for a walkthrough
//   node docker/showcase/showcase.mjs status              what is running, and its memory
//   node docker/showcase/showcase.mjs trust               export the edge's root certificate
//   node docker/showcase/showcase.mjs down                stop it and keep its data
//
// The same commands run the Demo environment on its instance, where infra/demo/demo.mjs sends them over SSM with
// SHOWCASE_ENV_FILE naming the env file rendered at deploy time (05-CONTEXT D-02).
// No command prints a secret. See docker/README.md, "Local showcase".
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { assertResettable, assertSettings, composeArgs, parseEnv, parseStackLabels, PROJECT, REALM_NAME, renderEnv, renderRealm,
  RESET_VOLUMES, SCIM_TOKEN, topUpEnv, withEnvValue } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const ENV_FILE = process.env.SHOWCASE_ENV_FILE ? path.resolve(process.env.SHOWCASE_ENV_FILE) : path.join(ROOT, 'docker/.env.showcase');
const GENERATED = path.join(HERE, '.generated');
const HR_RECONCILIATION_TASK = '11000000-0000-4000-8000-000000000310';
const HR_REFERENCE_PERSON = 'ada.lindqvist';
const DEMO_CLI = 'dist/src/iam/demo/bootstrap-cli.js';
const ATTACHMENTS_PREFIX = 'csrm/attachments/';

const log = line => console.log(`showcase: ${line}`);

function run(program, args, options = {}) {
  const result = spawnSync(program, args, { cwd: ROOT, encoding: 'utf8', stdio: options.capture ? ['pipe', 'pipe', 'pipe'] : 'inherit', input: options.input, env: options.env ?? process.env });
  if (result.error) throw result.error;
  if (result.status !== 0 && !options.allowFailure) {
    if (options.capture && result.stderr) process.stderr.write(result.stderr);
    throw new Error(`showcase: ${options.name ?? program} failed with exit code ${result.status}`);
  }
  return result;
}

/** Compose prefers the caller's shell to the env file, so the validated file's keys are taken out of the shell. */
function composeEnvironment() {
  const environment = { ...process.env };
  if (existsSync(ENV_FILE)) for (const key of parseEnv(readFileSync(ENV_FILE, 'utf8')).keys()) delete environment[key];
  return environment;
}

/** The stack the env file names, so each command lays the right overlays; local when there is no file yet. */
function stackOf() {
  return existsSync(ENV_FILE) ? parseEnv(readFileSync(ENV_FILE, 'utf8')).get('IDAMBOX_STACK') ?? 'local' : 'local';
}

const compose = (args, options) => run('docker', [...composeArgs({ envFile: ENV_FILE, stack: stackOf() }), ...args], { name: `docker compose ${args[0]}`, env: composeEnvironment(), ...options });

function settings() {
  if (!existsSync(ENV_FILE)) throw new Error('showcase: docker/.env.showcase is missing; run the secrets command first');
  const env = parseEnv(readFileSync(ENV_FILE, 'utf8'));
  return { env, ...assertSettings(env) };
}

function writeAtomically(file, text, mode) {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.new`;
  writeFileSync(temporary, text, { mode });
  chmodSync(temporary, mode);
  renameSync(temporary, file);
}

const writePrivate = (file, text) => writeAtomically(file, text, 0o600);

function secrets(force) {
  if (process.env.SHOWCASE_ENV_FILE) throw new Error('showcase: the Demo environment takes its settings from SSM; run node infra/demo/demo.mjs secrets');
  const example = readFileSync(path.join(HERE, 'showcase.env.example'), 'utf8');
  if (existsSync(ENV_FILE) && !force) {
    const toppedUp = topUpEnv(example, readFileSync(ENV_FILE, 'utf8'));
    if (!toppedUp) { log('docker/.env.showcase already exists; not changing it'); return; }
    writePrivate(ENV_FILE, toppedUp);
    log('added the settings docker/.env.showcase lacked and kept the rest. On a stack with data, run reset so Keycloak takes the new client.');
    return;
  }
  writePrivate(ENV_FILE, renderEnv(example));
  log('created docker/.env.showcase with fresh secrets. After --force on a stack with data, run reset.');
}

function renderRealmFile({ env, domain }) {
  const realm = JSON.parse(readFileSync(path.join(ROOT, 'docker/keycloak/import/idambox-realm.json'), 'utf8'));
  const { personas, samplePeople } = JSON.parse(readFileSync(path.join(HERE, 'personas.json'), 'utf8'));
  // Keycloak runs as another user, so the directory above the mount protects the secrets, not the file's own mode.
  mkdirSync(GENERATED, { recursive: true, mode: 0o700 });
  chmodSync(GENERATED, 0o700);
  writeAtomically(path.join(GENERATED, 'realm/idambox-realm.json'), renderRealm(realm, { env, personas, samplePeople, domain }), 0o644);
}

function assertNoDevelopmentStack() {
  // Stopped containers count: they keep the fixed names the showcase needs.
  const ids = run('docker', ['ps', '-a', '-q', '--filter', 'label=com.docker.compose.project=iam'], { capture: true }).stdout.trim();
  if (ids) throw new Error('showcase: the development infrastructure holds the container names; run docker compose down in docker/, which keeps its data');
}

function up({ wait = true } = {}) {
  const context = settings();
  assertNoDevelopmentStack();
  renderRealmFile(context);
  // The Demo environment runs the images deploy pulled from ECR, and never builds (05-CONTEXT D-03).
  const images = context.stack === 'demo' ? ['--pull', 'missing', '--no-build'] : ['--build'];
  log(context.stack === 'demo' ? 'starting every component from the deployed images' : 'starting every component; the first run builds the images');
  compose(['up', '-d', ...images, ...(wait ? ['--wait', '--wait-timeout', '600'] : [])]);
  return context;
}

async function waitFor(what, attempt, { seconds = 300, every = 5 } = {}) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    if (await attempt()) return;
    if (Date.now() >= deadline) throw new Error(`showcase: timed out waiting for ${what}`);
    await delay(every * 1000);
  }
}

// Credentials reach curl from a shell builtin on stdin, so they are never in a process's arguments.
const scimCurl = args => `printf 'header = "Authorization: Bearer %s"\\n' "$MIDPOINT_SCIM_TOKEN" | curl -K - ${args}`;
const adminCurl = args => `printf 'user = "administrator:%s"\\n' "$MP_SET_midpoint_administrator_initialPassword" | curl -K - ${args}`;

function scimStatus() {
  const script = scimCurl('-s -o /dev/null -w "%{http_code}" "$IDAMBOX_SCIM_URL/Users?count=1"');
  return compose(['exec', '-T', 'midpoint_server', 'sh', '-c', script], { capture: true, allowFailure: true }).stdout.trim();
}

/** A reference HR person, so personas in the same list cannot satisfy the check. */
function hrPersonProvisioned() {
  const script = scimCurl('-s -G --data-urlencode "filter=userName eq \\"$0\\"" "$IDAMBOX_SCIM_URL/Users"');
  const { stdout } = compose(['exec', '-T', 'midpoint_server', 'sh', '-c', script, HR_REFERENCE_PERSON], { capture: true, allowFailure: true });
  try { return JSON.parse(stdout).totalResults === 1; } catch { return false; }
}

function issueScimToken() {
  const { stdout } = compose(['exec', '-T', 'idambox-backend', 'node', DEMO_CLI, 'scim-token'], { capture: true, name: 'scim token' });
  const token = stdout.trim();
  if (!SCIM_TOKEN.test(token)) throw new Error('showcase: the SCIM token command gave no token');
  writePrivate(ENV_FILE, withEnvValue(readFileSync(ENV_FILE, 'utf8'), 'MIDPOINT_SCIM_TOKEN', token));
  log('issued midPoint\'s SCIM token');
}

async function bootstrap() {
  const { env, stack, domain } = up({ wait: false });
  log('waiting for Keycloak, the backend and midPoint');
  compose(['up', '-d', '--wait', '--wait-timeout', '900']);

  // First, and the password on stdin: without an administrator Strapi lets its first caller become one.
  const administrator = compose(['exec', '-T', 'idambox-backend', 'node', DEMO_CLI, 'strapi-admin'],
    { capture: true, input: `${env.get('STRAPI_ADMIN_PASSWORD')}\n`, name: 'Strapi administrator' });
  log(`Strapi administrator: ${administrator.stdout.trim()}`);

  log('registering the Identity Source and linking Demo personas');
  const manifest = readFileSync(path.join(HERE, 'personas.json'), 'utf8');
  const result = compose(['exec', '-T', 'idambox-backend', 'node', DEMO_CLI, 'personas'], { capture: true, input: manifest, name: 'demo bootstrap' });
  log(`personas: ${result.stdout.trim()}`);
  log('loading the CSRM reference data the Assessment scenario needs');
  const reference = compose(['exec', '-T', 'idambox-backend', 'node', DEMO_CLI, 'reference-data'], { capture: true, name: 'reference data' });
  log(`reference data: ${reference.stdout.trim()}`);

  // A token from before a reset or from another database answers 401, and only then is a new one issued.
  // Any other failure leaves a working token alone.
  const status = scimStatus();
  if (status !== '200' && status !== '401') throw new Error(`showcase: the SCIM check answered ${status || 'nothing'}`);
  const replaced = status === '401';
  if (replaced) {
    issueScimToken();
    compose(['up', '-d', '--wait', '--wait-timeout', '600', '--force-recreate', 'midpoint_init', 'midpoint_server']);
  }
  // The status proves the container's token, not midPoint's stored resource, which an interrupted run can leave behind.
  if (replaced || !hrPersonProvisioned()) {
    log('applying midPoint\'s objects');
    run('bash', ['docker/midpoint/reload.sh'], { name: 'reload.sh' });
    if (scimStatus() !== '200') throw new Error('showcase: midPoint cannot reach the backend over SCIM');
  }
  log('midPoint reaches the backend over SCIM across the Compose network');

  if (!hrPersonProvisioned()) {
    log('loading the HR reference data');
    const task = adminCurl(`-sS -o /dev/null -w "%{http_code}" -X POST http://localhost:8080/midpoint/ws/rest/tasks/${HR_RECONCILIATION_TASK}/run`);
    const answer = compose(['exec', '-T', 'midpoint_server', 'sh', '-c', task], { capture: true, name: 'HR reconciliation' }).stdout.trim();
    if (!/^2\d\d$/.test(answer)) throw new Error(`showcase: midPoint answered the HR reconciliation with ${answer || 'nothing'}`);
    await waitFor('HR people to reach IdamBox', hrPersonProvisioned);
  }
  log(`ready. Sign in at https://csrm.${domain} or https://lms.${domain} (stack ${stack}).`);
}

function dockerContext() {
  return execFileSync('docker', ['context', 'show'], { encoding: 'utf8' }).trim();
}

async function reset() {
  const { env } = settings();
  const target = { env, project: process.env.COMPOSE_PROJECT_NAME ?? PROJECT, dockerHost: process.env.DOCKER_HOST,
    dockerContext: process.env.DOCKER_CONTEXT ?? dockerContext() };
  // Before Docker is asked anything, then again with what Docker says is running.
  assertResettable({ ...target, containerStacks: [] });
  const labels = parseStackLabels(compose(['ps', '-a', '--format', '{{.Label "io.idambox.stack"}}'], { capture: true }).stdout);
  const stack = assertResettable({ ...target, containerStacks: labels, requireContainers: true });
  assertNoDevelopmentStack();
  log('discarding the stack\'s data');
  compose(['down']);
  if (stack === 'demo') {
    // With the instance role, under the prefix CSRM writes (05-CONTEXT D-07, D-13).
    log('clearing the attachments in S3');
    run('aws', ['s3', 'rm', `s3://${env.get('IDAMBOX_PRIVATE_S3_BUCKET')}/${ATTACHMENTS_PREFIX}`, '--recursive', '--only-show-errors',
      '--region', env.get('IDAMBOX_PRIVATE_S3_REGION')], { name: 'clearing the attachments' });
  }
  run('docker', ['volume', 'rm', '--force', ...RESET_VOLUMES.map(volume => `${PROJECT}_${volume}`)], { capture: true, name: 'docker volume rm' });
  await bootstrap();
}

function status() {
  compose(['ps', '-a', '--format', 'table {{.Service}}\t{{.Status}}']);
  const ids = compose(['ps', '-q'], { capture: true }).stdout.split(/\r?\n/).filter(Boolean);
  if (ids.length) run('docker', ['stats', '--no-stream', '--format', 'table {{.Name}}\t{{.MemUsage}}', ...ids]);
}

async function verify() {
  const { env, domain } = settings();
  const { personas } = JSON.parse(readFileSync(path.join(HERE, 'personas.json'), 'utf8'));
  const { verifySignIn } = await import('./verify.mjs');
  const results = await verifySignIn({ root: ROOT, domain, personas, password: env.get('DEMO_PERSONA_PASSWORD'),
    screenshotDir: process.env.SHOWCASE_SCREENSHOTS });
  for (const result of results) console.log(JSON.stringify(result));
  if (results.some(result => result.failures.length)) throw new Error('showcase: a persona did not see their part');
}

/** The Showcase scenarios against this stack. Every argument goes to Playwright, so --headed and --grep work. */
function scenarios(args) {
  const { env, stack } = settings();
  const environment = { ...process.env, SHOWCASE_TARGET: stack, SHOWCASE_PERSONA_PASSWORD: env.get('DEMO_PERSONA_PASSWORD') };
  if (args.includes('--headed') && !environment.SHOWCASE_SLOW_MO) environment.SHOWCASE_SLOW_MO = '250';
  // Playwright's own CLI through this Node, so arguments reach it unchanged on every platform, with no shell.
  const cli = createRequire(path.join(ROOT, 'apps/csrm/package.json')).resolve('@playwright/test/cli');
  const result = spawnSync(process.execPath, [cli, 'test', '-c', 'playwright.showcase.config.ts', ...args],
    { cwd: path.join(ROOT, 'apps/csrm'), stdio: 'inherit', env: environment });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`showcase: the scenarios failed with exit code ${result.status}`);
}

function trust() {
  const certificate = path.join(GENERATED, 'idambox-showcase-root.crt');
  const { stdout } = compose(['exec', '-T', 'edge', 'cat', '/data/caddy/pki/authorities/local/root.crt'], { capture: true, name: 'reading the root certificate' });
  mkdirSync(GENERATED, { recursive: true });
  writeFileSync(certificate, stdout);
  log(`wrote ${path.relative(ROOT, certificate)}. Trust it once; docker/README.md has the steps.`);
}

const [command, ...rest] = process.argv.slice(2);
const commands = { secrets: () => secrets(rest.includes('--force')), up, bootstrap, reset, verify, scenarios: () => scenarios(rest), status, trust,
  down: () => compose(['down']) };

if (!Object.hasOwn(commands, command ?? '')) {
  console.error(`usage: showcase.mjs ${Object.keys(commands).join('|')}`);
  process.exitCode = 2;
} else {
  try { await commands[command](); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
