// Pure logic of infra/demo/demo.mjs, tested by infra/demo/tests/demo.test.mjs without AWS.

export const REGION = 'ap-southeast-2';
export const DEMO_DOMAIN = 'demo.bproton.com';
export const HOSTNAMES = ['csrm', 'lms', 'auth', 'api', 'midpoint', 'mail'].map(name => `${name}.${DEMO_DOMAIN}`);
/** Each command and the arguments it takes (05-CONTEXT D-02 to D-04). */
export const COMMANDS = Object.freeze({
  start: [], stop: [], status: [], dns: [],
  secrets: ['--force'], ai: ['--model', '--base-url'],
  publish: ['<ref>'], deploy: ['<ref>'], bootstrap: [], reset: [], 'stack-status': [], scenarios: ['...'],
});
export const CERTIFICATE_AUTHORITY = 'letsencrypt.org';

// The tags Terraform puts on the instance, so the commands need no Terraform state.
export const INSTANCE_FILTERS = [
  'Name=tag:Project,Values=idambox',
  'Name=tag:Environment,Values=demo',
  'Name=tag:Name,Values=idambox-demo',
  'Name=instance-state-name,Values=pending,running,stopping,stopped',
];

/** The command and its options. Scenarios pass every argument on to Playwright; the others take only their own. */
export function parseCommand(argv) {
  const [command, ...rest] = argv;
  if (!Object.hasOwn(COMMANDS, command ?? '')) throw new Error(`usage: node infra/demo/demo.mjs <${Object.keys(COMMANDS).join('|')}>`);
  const accepted = COMMANDS[command];
  if (command === 'scenarios') return { command, args: rest };
  if (accepted.length === 0 && rest.length > 0) throw new Error(`demo: ${command} takes no arguments`);
  const options = {};
  const positional = [];
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--force' && accepted.includes('--force')) options.force = true;
    else if (['--model', '--base-url'].includes(arg) && accepted.includes(arg) && rest[i + 1] && !rest[i + 1].startsWith('--')) {
      options[arg === '--model' ? 'model' : 'baseUrl'] = rest[(i += 1)];
    } else if (!arg.startsWith('--') && accepted.includes('<ref>') && positional.length === 0) positional.push(arg);
    else throw new Error(`demo: ${command} does not take ${arg}`);
  }
  if (command === 'ai' && !options.model) throw new Error('demo: ai needs --model <name>');
  return { command, args: positional, options };
}

export function ec2Args(action, region, extra = []) {
  return ['ec2', action, ...extra, '--region', region, '--output', 'json'];
}

// The one demo instance in a describe-instances result. None or several is an error, never a guess.
export function pickInstance(described) {
  const instances = (described.Reservations ?? []).flatMap(reservation => reservation.Instances ?? []);
  if (instances.length === 0) throw new Error('demo: no demo instance found; has the stack in infra/demo been applied?');
  if (instances.length > 1) {
    throw new Error(`demo: ${instances.length} instances carry the demo tags (${instances.map(i => i.InstanceId).join(', ')}); expected one`);
  }
  const [instance] = instances;
  return {
    id: instance.InstanceId,
    state: instance.State?.Name ?? 'unknown',
    type: instance.InstanceType,
    publicIp: instance.PublicIpAddress ?? null,
  };
}

export function describeInstance({ id, state, type, publicIp }) {
  return `${id} (${type}) is ${state}${publicIp ? `, at ${publicIp}` : ''}`;
}

// The CAA set that applies to a hostname is the first non-empty one found climbing
// from the name towards the domain (RFC 8659). An empty result means any CA may issue.
export async function relevantCaa(hostname, lookup) {
  const labels = hostname.split('.');
  for (let i = 0; i < labels.length - 1; i += 1) {
    const name = labels.slice(i).join('.');
    const records = await lookup(name);
    if (records.length > 0) return { name, records };
  }
  return { name: null, records: [] };
}

const CAA_TAGS = ['issue', 'issuewild', 'iodef', 'contactemail', 'contactphone'];

// A record's tag and value, whatever case the tag is in. Node gives each record as
// { critical, <tag>: value }.
function caaEntry(record) {
  const [tag, value] = Object.entries(record).find(([key]) => key !== 'critical') ?? [];
  return { tag: tag?.toLowerCase(), value, critical: Boolean(record.critical) };
}

// Whether a CAA set lets the CA issue an ordinary (non-wildcard) certificate to
// Caddy, failing closed: a critical record with an unknown tag forbids issuance,
// and a record that pins an ACME account (accounturi) or excludes HTTP-01
// (validationmethods) counts as blocking, since Caddy's account is new.
export function caaAllows(records, authority = CERTIFICATE_AUTHORITY) {
  const entries = records.map(caaEntry);
  if (entries.some(({ tag, critical }) => critical && !CAA_TAGS.includes(tag))) return false;
  const issue = entries.filter(({ tag }) => tag === 'issue');
  if (issue.length === 0) return true;
  return issue.some(({ value }) => {
    const [issuer, ...parameters] = String(value).split(';').map(part => part.trim());
    if (issuer.toLowerCase() !== authority) return false;
    return parameters.filter(Boolean).every(parameter => {
      const [key, setting = ''] = parameter.split('=').map(part => part.trim().toLowerCase());
      if (key === 'validationmethods') return setting.split(',').includes('http-01');
      return key !== 'accounturi';
    });
  });
}

// CAA records from a DNS-over-HTTPS JSON answer (RFC 8484 JSON API), in Node's
// resolveCaa shape. Used when a network drops CAA queries over plain DNS. Records
// come in presentation form (0 issue "letsencrypt.org") or RFC 3597 hex (\# 22 00 05 ...).
export const DOH_URL = 'https://cloudflare-dns.com/dns-query';

export function parseDohCaa(answer) {
  if (answer.Status === 3) return [];
  if (answer.Status !== 0) throw new Error(`demo: DNS over HTTPS answered with status ${answer.Status}`);
  return (answer.Answer ?? []).filter(record => record.type === 257).map(({ data }) => {
    const generic = data.match(/^\\#\s+\d+\s+([0-9a-f\s]+)$/i);
    if (generic) {
      const bytes = Buffer.from(generic[1].replace(/\s+/g, ''), 'hex');
      const tagLength = bytes[1];
      return { critical: bytes[0], [bytes.subarray(2, 2 + tagLength).toString('ascii').toLowerCase()]: bytes.subarray(2 + tagLength).toString('utf8') };
    }
    const text = data.match(/^(\d+)\s+(\S+)\s+"?(.*?)"?$/);
    if (!text) throw new Error(`demo: cannot read the CAA record ${JSON.stringify(data)}`);
    return { critical: Number(text[1]), [text[2].toLowerCase()]: text[3].replace(/\\"/g, '"') };
  });
}

// One line per hostname, and whether every hostname resolves to the Elastic IP and may get a certificate.
export async function checkDns({ hostnames = HOSTNAMES, expectedIp, resolve4, resolveCaa }) {
  const lines = [];
  let ok = true;
  for (const hostname of hostnames) {
    let addresses;
    try {
      addresses = await resolve4(hostname);
    } catch (error) {
      addresses = [];
      if (!['ENOTFOUND', 'ENODATA'].includes(error.code)) throw error;
    }
    const resolves = addresses.length === 1 && addresses[0] === expectedIp;
    const caa = await relevantCaa(hostname, resolveCaa);
    const allowed = caaAllows(caa.records);
    ok &&= resolves && allowed;
    const where = addresses.length > 0 ? addresses.join(', ') : 'nothing';
    const caaNote = caa.name ? `CAA on ${caa.name} ${allowed ? 'allows' : 'blocks'} ${CERTIFICATE_AUTHORITY}` : 'no CAA record';
    lines.push(`${resolves ? 'ok  ' : 'FAIL'} ${hostname} -> ${where}${resolves ? '' : ` (expected ${expectedIp})`}; ${caaNote}`);
  }
  return { ok, lines };
}

// --- Phase 5: the Demo environment's deployment (05-CONTEXT.md) ---

export const PARAMETER_PATH = '/idambox/demo';
export const REPOSITORIES = Object.freeze({
  'idambox-backend': { dockerfile: 'docker/idambox-backend/Dockerfile', context: '.' },
  'idambox-csrm': { dockerfile: 'docker/idambox-csrm/Dockerfile', context: '.' },
  'idambox-lms': { dockerfile: 'docker/idambox-lms/Dockerfile', context: '.' },
  'idambox-midpoint': { dockerfile: 'docker/midpoint/Dockerfile', context: 'docker/midpoint' },
});
/** What a release carries to the instance: the Compose files, the showcase and midPoint's files, and these scripts. */
export const RELEASE_PATHS = Object.freeze(['docker', 'infra/demo']);
export const DEFAULT_AI_BASE_URL = 'https://api.openai.com/v1';
export const CONSOLE_GATE_USER = 'presenter';
/** The edge's image, which also hashes the gate's password. docker/docker-compose.local.yaml names the same one. */
export const CADDY_IMAGE = 'caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0';
const SHA = /^[0-9a-f]{40}$/;

export function assertSha(sha) {
  if (!SHA.test(sha ?? '')) throw new Error('demo: not a full git SHA');
  return sha;
}

/**
 * Which secrets to write: every placeholder of the showcase example and the console gate, except those SSM already
 * holds, unless forced. The gate's password and hash are always written together.
 */
export function planSecrets(exampleKeys, existingNames, { force = false } = {}) {
  const wanted = [...exampleKeys, 'CONSOLE_GATE_PASSWORD'];
  const existing = new Set(existingNames.map(name => name.split('/').at(-1)));
  const missing = force ? wanted : wanted.filter(key => !existing.has(key));
  const gate = missing.includes('CONSOLE_GATE_PASSWORD') || !existing.has('CONSOLE_GATE_HASH');
  const keys = missing.filter(key => key !== 'CONSOLE_GATE_PASSWORD');
  return { keys, gate };
}

export function secretName(key) {
  return `${PARAMETER_PATH}/secrets/${key}`;
}

export function configName(key) {
  return `${PARAMETER_PATH}/config/${key}`;
}

/** The AI settings for both roles, the key as a SecureString (EXT-02). */
export function aiParameters({ model, baseUrl = DEFAULT_AI_BASE_URL, key }) {
  if (!/^https:\/\/\S+$/.test(baseUrl)) throw new Error('demo: the AI base URL must be https');
  if (!key || /\s/.test(key)) throw new Error('demo: the AI key is empty or holds whitespace');
  // API keys are letters, digits, '-', '_' and '.'; anything else was picked up from the terminal, never the key.
  if (!/^[A-Za-z0-9_.-]{20,}$/.test(key)) throw new Error('demo: the AI key holds characters an API key does not; paste it again');
  const parameters = [{ Name: configName('CSRM_AI_PROVIDER'), Type: 'String', Value: 'openai-compatible' }];
  for (const role of ['ASSESSMENT', 'QUESTIONNAIRE']) {
    parameters.push({ Name: configName(`CSRM_AI_${role}_BASE_URL`), Type: 'String', Value: baseUrl });
    parameters.push({ Name: configName(`CSRM_AI_${role}_MODEL`), Type: 'String', Value: model });
    parameters.push({ Name: secretName(`CSRM_AI_${role}_API_KEY`), Type: 'SecureString', Value: key });
  }
  return parameters;
}

export function imageRef(registry, repository, sha) {
  return `${registry}/${repository}:${assertSha(sha)}`;
}

/**
 * The environment for the ECR login and pushes: a temporary Docker config, and the daemon the builds used. Docker keeps
 * the current context in the config it reads, so the temporary one alone falls back to /var/run/docker.sock, which
 * Docker Desktop on macOS does not create. The endpoint comes from `docker context inspect` with the user's own config;
 * a DOCKER_HOST already set is kept, since it wins over any context.
 */
export function pushEnvironment(env, { dockerConfig, endpoint }) {
  const pushEnv = { ...env, DOCKER_CONFIG: dockerConfig };
  delete pushEnv.DOCKER_CONTEXT;
  if (!env.DOCKER_HOST && endpoint) pushEnv.DOCKER_HOST = endpoint;
  return pushEnv;
}

/**
 * The script Run Command runs as root on the instance for a deployment: Node for the scripts, the release unpacked
 * once into its own directory, `current` pointed at it, then the instance side of the deployment.
 */
export function deployScript({ sha, bucket, region }) {
  assertSha(sha);
  if (!/^[a-z0-9.-]{3,63}$/.test(bucket)) throw new Error('demo: not a bucket name');
  return [
    'set -euo pipefail',
    // Run Command starts with a bare environment; docker login keeps its credentials under HOME.
    'export HOME=/root',
    'command -v node >/dev/null || dnf install -y --setopt=retries=10 nodejs',
    'base=/opt/idambox',
    `release="$base/releases/${sha}"`,
    'if [ ! -d "$release" ]; then',
    '  work=$(mktemp -d)',
    `  aws s3 cp --only-show-errors --region ${region} "s3://${bucket}/releases/${sha}.tar.gz" "$work/release.tar.gz"`,
    '  rm -rf "$release.new"',
    '  install -d -m 0750 "$release.new"',
    '  tar -xzf "$work/release.tar.gz" -C "$release.new"',
    '  mv "$release.new" "$release"',
    '  rm -rf "$work"',
    'fi',
    'ln -sfn "$release" "$base/current"',
    'cd "$release"',
    `node infra/demo/instance.mjs deploy ${sha}`,
  ];
}

/** One showcase command on the instance, in the deployed release, with the deploy-time env file. */
export function showcaseScript(command) {
  if (!['bootstrap', 'reset', 'status', 'up'].includes(command)) throw new Error(`demo: ${command} is not run on the instance`);
  return [
    'set -euo pipefail',
    'export HOME=/root',
    'cd /opt/idambox/current',
    `SHOWCASE_ENV_FILE=/opt/idambox/demo.env node docker/showcase/showcase.mjs ${command}`,
  ];
}

/** idambox-backend's fixed address in docker/docker-compose.demo.yaml. */
export const METADATA_CLIENT = '172.30.254.10';
export const METADATA_GUARD = 'idambox-metadata-guard.service';

/**
 * The systemd unit that keeps the instance role's credentials from every container but the backend. Container traffic
 * enters the host through PREROUTING and the host's own does not, so the deployment still reads its parameters. The
 * rules have a chain of their own, filled again on every start, and exist before Docker starts a container.
 */
export function metadataGuardUnit(client = METADATA_CLIENT) {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(client)) throw new Error('demo: not an IPv4 address');
  return `[Unit]
Description=Refuse the instance metadata address to every container but idambox-backend
Before=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/sh -ec 'iptables -w -t raw -N IDAMBOX-IMDS 2>/dev/null || iptables -w -t raw -F IDAMBOX-IMDS; \\
  iptables -w -t raw -A IDAMBOX-IMDS ! -i lo ! -s ${client}/32 -j DROP; \\
  iptables -w -t raw -C PREROUTING -d 169.254.169.254/32 -j IDAMBOX-IMDS 2>/dev/null || iptables -w -t raw -I PREROUTING -d 169.254.169.254/32 -j IDAMBOX-IMDS'

[Install]
WantedBy=docker.service multi-user.target
`;
}

export const TERMINAL_STATUSES = Object.freeze(['Success', 'Failed', 'Cancelled', 'TimedOut', 'Cancelling', 'Undeliverable', 'Terminated', 'InvalidPlatform', 'AccessDenied']);
