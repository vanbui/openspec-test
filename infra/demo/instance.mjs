#!/usr/bin/env node
// The instance side of a deployment, run as root by Run Command from the release directory
// (infra/demo/demo.mjs deploy sends it). It never prints a secret.
//
//   node infra/demo/instance.mjs deploy <sha>
//
// Reads /idambox/demo from SSM Parameter Store into the owner-only /opt/idambox/demo.env,
// keeping the SCIM token bootstrap wrote, logs in to ECR, and starts the stack from the
// images tagged <sha> (05-CONTEXT.md, D-02 to D-04).
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv, renderDemoEnv } from '../../docker/showcase/lib.mjs';
import { assertSha, METADATA_GUARD, metadataGuardUnit, PARAMETER_PATH, REGION } from './lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ENV_FILE = '/opt/idambox/demo.env';
const region = process.env.AWS_REGION || REGION;
const log = line => console.log(`instance: ${line}`);

function run(program, args, { input, capture = false, name = program } = {}) {
  const result = spawnSync(program, args, { cwd: ROOT, encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', capture ? 'pipe' : 'inherit', 'pipe'],
    env: { ...process.env, SHOWCASE_ENV_FILE: ENV_FILE } });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.stderr.write(result.stderr ?? '');
    throw new Error(`instance: ${name} failed with exit code ${result.status}`);
  }
  return result.stdout;
}

function readParameters() {
  const answer = JSON.parse(run('aws', ['ssm', 'get-parameters-by-path', '--path', PARAMETER_PATH, '--recursive', '--with-decryption',
    '--region', region, '--output', 'json'], { capture: true, name: 'reading the parameters' }));
  return answer.Parameters.map(({ Name, Value }) => [Name, Value]);
}

/** Before the stack starts, so no container it starts ever reaches the role's credentials (platform 03-CONTEXT D-06). */
function guardMetadata() {
  writeFileSync(`/etc/systemd/system/${METADATA_GUARD}`, metadataGuardUnit(), { mode: 0o644 });
  run('systemctl', ['daemon-reload']);
  run('systemctl', ['enable', METADATA_GUARD], { name: 'enabling the metadata guard' });
  run('systemctl', ['restart', METADATA_GUARD], { name: 'starting the metadata guard' });
  log('only the backend container can reach the instance role');
}

function deploy(sha) {
  assertSha(sha);
  guardMetadata();
  const previous = existsSync(ENV_FILE) ? parseEnv(readFileSync(ENV_FILE, 'utf8')) : new Map();
  const text = renderDemoEnv(readFileSync(path.join(ROOT, 'docker/showcase/showcase.env.example'), 'utf8'),
    { parameters: readParameters(), imageTag: sha, previous });
  const temporary = `${ENV_FILE}.new`;
  writeFileSync(temporary, text, { mode: 0o600 });
  chmodSync(temporary, 0o600);
  renameSync(temporary, ENV_FILE);
  log('rendered /opt/idambox/demo.env from SSM');

  const registry = parseEnv(text).get('IDAMBOX_REGISTRY');
  const password = run('aws', ['ecr', 'get-login-password', '--region', region], { capture: true, name: 'ecr get-login-password' });
  run('docker', ['login', '--username', 'AWS', '--password-stdin', registry], { input: password, capture: true, name: 'docker login' });
  log(`logged in to ${registry}`);
  run('node', ['docker/showcase/showcase.mjs', 'up'], { name: 'showcase up' });
  log(`release ${sha} is running`);
}

const [command, sha, ...rest] = process.argv.slice(2);
try {
  if (command !== 'deploy' || rest.length > 0) throw new Error('usage: node infra/demo/instance.mjs deploy <sha>');
  deploy(sha);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
