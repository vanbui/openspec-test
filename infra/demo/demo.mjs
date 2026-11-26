#!/usr/bin/env node
// The Demo environment's instance commands, run from anywhere in the repository:
//
//   node infra/demo/demo.mjs start    start the instance and wait until it runs
//   node infra/demo/demo.mjs stop     stop it and wait; its data stays on EBS
//   node infra/demo/demo.mjs status   its state, type and Elastic IP
//   node infra/demo/demo.mjs dns      check the A records and the CAA records
//
// The Demo environment itself (README, "Phase 5: bring up the Demo environment"):
//
//   node infra/demo/demo.mjs secrets [--force]                generate the demo's secrets into SSM
//   node infra/demo/demo.mjs ai --model <m> [--base-url <u>]  the AI provider; the key is read from stdin
//   node infra/demo/demo.mjs publish [ref]                    build the images at ref (HEAD) and push them to ECR
//   node infra/demo/demo.mjs deploy [ref]                     run the release at ref (HEAD) on the instance
//   node infra/demo/demo.mjs bootstrap|reset|stack-status     the showcase's commands, on the instance
//   node infra/demo/demo.mjs scenarios [playwright args]      the Showcase scenarios against the Demo target
//
// They use the AWS CLI with your usual credentials, in AWS_REGION or ap-southeast-2, and
// never print a secret. See infra/demo/README.md.
import { spawnSync } from 'node:child_process';
import { promises as dns } from 'node:dns';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv, randomSecret, SECRET_LENGTH } from '../../docker/showcase/lib.mjs';
import { aiParameters, assertSha, checkDns, configName, CONSOLE_GATE_USER, deployScript, describeInstance, DOH_URL, ec2Args, imageRef,
  INSTANCE_FILTERS, PARAMETER_PATH, parseCommand, parseDohCaa, pickInstance, planSecrets, pushEnvironment, REGION, RELEASE_PATHS, REPOSITORIES, secretName,
  showcaseScript, TERMINAL_STATUSES } from './lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CADDY_IMAGE = 'caddy:2.10.2-alpine';
const DOCKER_FILE_STORE_CONFIG = { auths: { 'idambox.invalid': {} } };
// The AWS CLI on Windows writes in the console's code page unless Python runs in UTF-8 mode.
const AWS_ENV = { ...process.env, PYTHONUTF8: '1' };
const region = process.env.AWS_REGION || REGION;
const log = line => console.log(`demo: ${line}`);

function aws(args) {
  const result = spawnSync('aws', [...args, ...(args.includes('--output') ? [] : ['--output', 'json'])], { encoding: 'utf8', env: AWS_ENV, stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error) throw new Error(`demo: cannot run the AWS CLI (${result.error.code ?? result.error.message})`);
  if (result.status !== 0) {
    process.stderr.write(result.stderr);
    throw new Error(`demo: aws ${args.slice(0, 2).join(' ')} failed with exit code ${result.status}`);
  }
  if (args.includes('text')) return result.stdout.trim();
  return result.stdout.trim() ? JSON.parse(result.stdout) : null;
}

function findInstance() {
  return pickInstance(aws(ec2Args('describe-instances', region, ['--filters', ...INSTANCE_FILTERS])));
}

function startOrStop(action) {
  const instance = findInstance();
  const [call, wait, target] = action === 'start'
    ? ['start-instances', 'instance-running', 'running']
    : ['stop-instances', 'instance-stopped', 'stopped'];
  // A stopping instance cannot be started until it has stopped, nor a pending one stopped until it runs.
  if (action === 'start' && instance.state === 'stopping') aws(ec2Args('wait', region, ['instance-stopped', '--instance-ids', instance.id]));
  if (action === 'stop' && instance.state === 'pending') aws(ec2Args('wait', region, ['instance-running', '--instance-ids', instance.id]));
  if (instance.state !== target) {
    aws(ec2Args(call, region, ['--instance-ids', instance.id]));
    log(`waiting for ${instance.id} to be ${target}`);
    aws(ec2Args('wait', region, [wait, '--instance-ids', instance.id]));
  }
  log(describeInstance(findInstance()));
  if (action === 'start') log('midPoint takes a few minutes to start after the instance does');
}

async function caaOverHttps(name) {
  const url = `${DOH_URL}?${new URLSearchParams({ name, type: 'CAA' })}`;
  const response = await fetch(url, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`demo: DNS over HTTPS failed with HTTP ${response.status} for ${name}`);
  return parseDohCaa(await response.json());
}

async function checkRecords() {
  const instance = findInstance();
  if (!instance.publicIp) throw new Error('demo: the instance has no Elastic IP');
  const resolver = new dns.Resolver({ timeout: 3000, tries: 2 });
  let viaHttps = false;
  // Some routers and networks drop CAA queries over plain DNS. After the first one goes
  // unanswered, every CAA query is made over HTTPS, and each name is looked up once.
  const caa = new Map();
  const resolveCaa = name => {
    if (!caa.has(name)) {
      caa.set(name, (viaHttps ? Promise.reject(Object.assign(new Error('over HTTPS'), { code: 'ETIMEOUT' })) : resolver.resolveCaa(name))
        .catch(error => {
          if (['ENOTFOUND', 'ENODATA'].includes(error.code)) return [];
          if (!['ETIMEOUT', 'ECONNREFUSED', 'ESERVFAIL'].includes(error.code)) throw error;
          viaHttps = true;
          return caaOverHttps(name);
        }));
    }
    return caa.get(name);
  };
  const { ok, lines } = await checkDns({ expectedIp: instance.publicIp, resolve4: name => resolver.resolve4(name), resolveCaa });
  if (viaHttps) log(`CAA queries over plain DNS went unanswered here, so they were made over HTTPS (${DOH_URL})`);
  for (const line of lines) console.log(line);
  if (!ok) throw new Error('demo: the DNS records are not ready (README, "DNS records")');
  log('every hostname resolves to the Elastic IP, and Let\'s Encrypt may issue for it');
}

/** A local program, failing loudly. Input reaches it on stdin, never in its arguments. */
function local(program, args, { input, capture = true, cwd = ROOT, env = process.env } = {}) {
  const result = spawnSync(program, args, { cwd, encoding: 'utf8', input, env,
    stdio: [input === undefined ? 'ignore' : 'pipe', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'] });
  if (result.error) throw new Error(`demo: cannot run ${program} (${result.error.code ?? result.error.message})`);
  if (result.status !== 0) {
    if (capture) process.stderr.write(result.stderr);
    throw new Error(`demo: ${program} ${args[0]} failed with exit code ${result.status}`);
  }
  return capture ? result.stdout.trim() : '';
}

/** A temporary owner-only file for one AWS CLI input, removed whatever happens (D-04). */
function withPrivateFile(contents, use) {
  const directory = mkdtempSync(path.join(tmpdir(), 'idambox-demo-'));
  try {
    const file = path.join(directory, 'input.json');
    writeFileSync(file, contents, { mode: 0o600 });
    return use(`file://${file.replaceAll('\\', '/')}`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Each value goes through an owner-only input file, so none is on a command line. */
function putParameters(parameters) {
  for (const parameter of parameters) {
    withPrivateFile(JSON.stringify({ ...parameter, Overwrite: true }), input => aws(['ssm', 'put-parameter', '--region', region, '--cli-input-json', input]));
    log(`wrote ${parameter.Name}`);
  }
}

function parameterNames(prefix) {
  return aws(['ssm', 'get-parameters-by-path', '--region', region, '--path', prefix, '--recursive']).Parameters.map(({ Name }) => Name);
}

function readParameter(name) {
  return aws(['ssm', 'get-parameter', '--region', region, '--name', name, '--with-decryption']).Parameter.Value;
}

function secrets(force) {
  const example = parseEnv(readFileSync(path.join(ROOT, 'docker/showcase/showcase.env.example'), 'utf8'));
  const placeholders = [...example].filter(([, value]) => value === 'change-me').map(([key]) => key);
  const { keys, gate } = planSecrets(placeholders, parameterNames(`${PARAMETER_PATH}/secrets`), { force });
  const parameters = keys.map(key => ({ Name: secretName(key), Type: 'SecureString', Value: randomSecret(SECRET_LENGTH[key]) }));
  if (gate) {
    const password = randomSecret(24);
    // Caddy's own hashing, from standard input, in the image the edge runs (D-05).
    const hash = local('docker', ['run', '--rm', '-i', CADDY_IMAGE, 'caddy', 'hash-password'], { input: `${password}\n` });
    parameters.push({ Name: secretName('CONSOLE_GATE_USER'), Type: 'SecureString', Value: CONSOLE_GATE_USER },
      { Name: secretName('CONSOLE_GATE_PASSWORD'), Type: 'SecureString', Value: password },
      { Name: secretName('CONSOLE_GATE_HASH'), Type: 'SecureString', Value: hash });
  }
  if (parameters.length === 0) { log('every secret is already in SSM; --force replaces them'); return; }
  putParameters(parameters);
  log(force ? 'replaced the secrets; deploy, then reset, so the stack takes them' : 'the secrets are in SSM');
}

/**
 * One line from a terminal, without echoing it, ended by Enter. Windows consoles do not end standard input on Ctrl-Z,
 * so the key never waits for end-of-input there. Piped input is read to its end.
 */
async function readSecretLine(prompt) {
  if (!process.stdin.isTTY) {
    let text = '';
    for await (const chunk of process.stdin) text += chunk;
    return text.split(/\r?\n/)[0];
  }
  process.stderr.write(prompt);
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  let line = '';
  try {
    for await (const raw of process.stdin) {
      // Some terminals wrap a paste in bracketed-paste markers (ESC [200~ ... ESC [201~), which are not the key.
      const chunk = raw.replace(/\u001b\[20[01]~/g, '');
      for (const char of chunk) {
        if (char === '\u0003') throw new Error('demo: cancelled');
        if (char === '\r' || char === '\n') return line;
        if (char === '\u0008' || char === '\u007f') line = line.slice(0, -1);
        else if (char >= ' ') line += char;
      }
    }
    return line;
  } finally {
    process.stdin.setRawMode(false);
    process.stdin.pause();
    process.stderr.write('\n');
  }
}

async function ai({ model, baseUrl }) {
  const key = await readSecretLine('demo: paste the dedicated AI key and press Enter (it is not shown): ');
  putParameters(aiParameters({ model, baseUrl, key: key.trim() }));
  log('the AI provider is set; deploy again so the stack takes it');
}

function resolveSha(ref = 'HEAD') {
  return assertSha(local('git', ['rev-parse', '--verify', `${ref}^{commit}`]));
}

const registry = () => readParameter(configName('IDAMBOX_REGISTRY'));

function imageExists(repository, sha) {
  const result = spawnSync('aws', ['ecr', 'describe-images', '--region', region, '--repository-name', repository, '--image-ids', `imageTag=${sha}`, '--output', 'json'],
    { encoding: 'utf8', env: AWS_ENV, stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error) throw new Error(`demo: cannot run the AWS CLI (${result.error.code ?? result.error.message})`);
  if (result.status === 0) return true;
  if (/ImageNotFoundException/.test(result.stderr)) return false;
  process.stderr.write(result.stderr);
  throw new Error(`demo: cannot check ${repository} in ECR`);
}

function publish(ref) {
  const sha = resolveSha(ref);
  // The images are built from the working tree, so it must be exactly that commit (D-03).
  if (local('git', ['rev-parse', 'HEAD']) !== sha) throw new Error(`demo: check out ${sha} before publishing it`);
  if (local('git', ['status', '--porcelain'])) throw new Error('demo: the working tree has changes; publish builds only a clean commit');
  const target = registry();
  // ECR's token is longer than Windows' Credential Manager accepts ("The stub received bad data"), so the login and
  // pushes use a temporary owner-only Docker config, removed afterwards; builds use yours. A config holding no auth
  // entry makes Docker fall back to the platform's helper (wincred) again, so it holds one placeholder. The pushes
  // reach the daemon your current context names, which the temporary config does not know.
  const endpoint = process.env.DOCKER_HOST ? '' : local('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
  const dockerConfig = mkdtempSync(path.join(tmpdir(), 'idambox-docker-'));
  try {
    writeFileSync(path.join(dockerConfig, 'config.json'), `${JSON.stringify(DOCKER_FILE_STORE_CONFIG)}\n`, { mode: 0o600 });
    const pushEnv = pushEnvironment(process.env, { dockerConfig, endpoint });
    local('docker', ['login', '--username', 'AWS', '--password-stdin', target],
      { input: aws(['ecr', 'get-login-password', '--region', region, '--output', 'text']), env: pushEnv });
    for (const [repository, { dockerfile, context }] of Object.entries(REPOSITORIES)) {
      if (imageExists(repository, sha)) { log(`${repository}:${sha} is already in ECR`); continue; }
      const image = imageRef(target, repository, sha);
      log(`building ${repository}`);
      local('docker', ['build', '--platform', 'linux/amd64', '-f', dockerfile, '-t', image, context], { capture: false });
      local('docker', ['push', image], { capture: false, env: pushEnv });
    }
  } finally {
    rmSync(dockerConfig, { recursive: true, force: true });
  }
  log(`published ${sha}`);
}

/** Run Command as root on the instance, waiting for the end and showing its output (D-02). */
async function runOnInstance(lines, what, { seconds = 3600 } = {}) {
  const instance = findInstance();
  if (instance.state !== 'running') throw new Error('demo: the instance is not running; run start first');
  const commandId = withPrivateFile(JSON.stringify({ commands: lines, executionTimeout: [String(seconds)] }), input => aws(['ssm', 'send-command',
    '--region', region, '--instance-ids', instance.id, '--document-name', 'AWS-RunShellScript', '--comment', `idambox demo ${what}`,
    '--timeout-seconds', '600', '--parameters', input]).Command.CommandId);
  log(`${what}: Run Command ${commandId} on ${instance.id}`);
  for (;;) {
    await delay(10_000);
    const invocation = spawnSync('aws', ['ssm', 'get-command-invocation', '--region', region, '--command-id', commandId, '--instance-id', instance.id,
      '--output', 'json'], { encoding: 'utf8', env: AWS_ENV, stdio: ['ignore', 'pipe', 'pipe'] });
    if (invocation.status !== 0) continue; // Not registered yet.
    const { Status, StandardOutputContent, StandardErrorContent } = JSON.parse(invocation.stdout);
    if (!TERMINAL_STATUSES.includes(Status)) continue;
    process.stdout.write(StandardOutputContent);
    if (Status !== 'Success') {
      process.stderr.write(StandardErrorContent);
      throw new Error(`demo: ${what} ended ${Status} on the instance`);
    }
    return;
  }
}

async function deploy(ref) {
  const sha = resolveSha(ref);
  const missing = Object.keys(REPOSITORIES).filter(repository => !imageExists(repository, sha));
  if (missing.length) throw new Error(`demo: ${missing.join(', ')} has no image ${sha}; run publish ${sha} first`);
  const bucket = readParameter(configName('IDAMBOX_DEPLOY_BUCKET'));
  const directory = mkdtempSync(path.join(tmpdir(), 'idambox-demo-'));
  try {
    const bundle = path.join(directory, 'release.tar.gz');
    local('git', ['archive', '--format=tar.gz', '-o', bundle, sha, ...RELEASE_PATHS]);
    aws(['s3', 'cp', '--only-show-errors', '--region', region, bundle, `s3://${bucket}/releases/${sha}.tar.gz`, '--output', 'text']);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  log(`uploaded release ${sha}`);
  await runOnInstance(deployScript({ sha, bucket, region }), 'deploy');
}

/** The scenarios on this machine against the Demo target; the operator seam reaches the instance over SSM (D-12). */
function scenarios(args) {
  const instance = findInstance();
  const environment = { ...process.env, SHOWCASE_TARGET: 'demo', SHOWCASE_INSTANCE_ID: instance.id, AWS_REGION: region,
    SHOWCASE_PERSONA_PASSWORD: readParameter(secretName('DEMO_PERSONA_PASSWORD')),
    SHOWCASE_CONSOLE_USER: readParameter(secretName('CONSOLE_GATE_USER')),
    SHOWCASE_CONSOLE_PASSWORD: readParameter(secretName('CONSOLE_GATE_PASSWORD')) };
  if (args.includes('--headed') && !environment.SHOWCASE_SLOW_MO) environment.SHOWCASE_SLOW_MO = '250';
  // Playwright's own CLI through this Node, so arguments reach it unchanged on every platform, with no shell.
  const cli = createRequire(path.join(ROOT, 'apps/csrm/package.json')).resolve('@playwright/test/cli');
  local(process.execPath, [cli, 'test', '-c', 'playwright.showcase.config.ts', ...args], { capture: false, cwd: path.join(ROOT, 'apps/csrm'), env: environment });
}

try {
  const { command, args, options } = parseCommand(process.argv.slice(2));
  if (command === 'start' || command === 'stop') startOrStop(command);
  else if (command === 'status') log(describeInstance(findInstance()));
  else if (command === 'dns') await checkRecords();
  else if (command === 'secrets') secrets(Boolean(options.force));
  else if (command === 'ai') await ai(options);
  else if (command === 'publish') publish(args[0]);
  else if (command === 'deploy') await deploy(args[0]);
  else if (command === 'scenarios') scenarios(args);
  else if (command === 'stack-status') await runOnInstance(showcaseScript('status'), 'stack status', { seconds: 300 });
  else await runOnInstance(showcaseScript(command), command);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
