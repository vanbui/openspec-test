// Static guardrails for the Demo environment (Phase 5) and its deployment logic. No AWS needed:
//   node --test infra/demo/tests/environment.test.mjs
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { assertSettings, parseEnv, renderDemoEnv, renderEnv } from '../../../docker/showcase/lib.mjs';
import { aiParameters, CADDY_IMAGE, deployScript, imageRef, METADATA_CLIENT, metadataGuardUnit, planSecrets, pushEnvironment, showcaseScript } from '../lib.mjs';

const read = (file) => readFile(new URL(`../../../${file}`, import.meta.url), 'utf8');
const tfNames = (await readdir(new URL('../../../infra/demo', import.meta.url))).filter(name => name.endsWith('.tf'));
const stack = (await Promise.all(tfNames.map(name => read(`infra/demo/${name}`)))).join('\n');
const code = stack.split('\n').filter(line => !line.trimStart().startsWith('#')).join('\n');

function resource(type, name) {
  const match = stack.match(new RegExp(`^resource "${type}" "${name}" \\{\\n([\\s\\S]*?)^\\}`, 'm'));
  assert.ok(match, `resource ${type}.${name}`);
  return match[1];
}

const statement = (sid) => {
  const match = code.match(new RegExp(`sid\\s+= "${sid}"[\\s\\S]*?\\n {2}\\}`));
  assert.ok(match, sid);
  return match[0];
};

test('attachments are private, versioned and KMS-encrypted, with the README lifecycle and TLS only', () => {
  assert.match(resource('aws_kms_key', 'attachments'), /enable_key_rotation\s+= true/);
  const block = resource('aws_s3_bucket_public_access_block', 'private');
  for (const flag of ['block_public_acls', 'block_public_policy', 'ignore_public_acls', 'restrict_public_buckets']) {
    assert.match(block, new RegExp(`${flag}\\s+= true`), flag);
  }
  assert.match(block, /attachments = aws_s3_bucket\.attachments\.id, deploy = aws_s3_bucket\.deploy\.id/);
  assert.match(resource('aws_s3_bucket_ownership_controls', 'private'), /object_ownership = "BucketOwnerEnforced"/);
  const encryption = resource('aws_s3_bucket_server_side_encryption_configuration', 'attachments');
  assert.match(encryption, /sse_algorithm\s+= "aws:kms"/);
  assert.match(encryption, /kms_master_key_id = aws_kms_key\.attachments\.arn/);
  assert.match(resource('aws_s3_bucket_versioning', 'attachments'), /status = "Enabled"/);
  const lifecycle = resource('aws_s3_bucket_lifecycle_configuration', 'attachments');
  assert.match(lifecycle, /noncurrent_days = 30/);
  assert.match(lifecycle, /days_after_initiation = 1/);
  assert.doesNotMatch(lifecycle, /transition|\bexpiration \{/);
  assert.match(stack, /variable\s+= "aws:SecureTransport"/);
  assert.match(resource('aws_s3_bucket_policy', 'tls_only'), /attachments = aws_s3_bucket\.attachments\.id, deploy = aws_s3_bucket\.deploy\.id/);
});

test('the instance role holds the README least privilege on attachments and nothing on versions', () => {
  assert.doesNotMatch(code, /s3:GetObjectVersion|s3:DeleteObjectVersion|s3:PutObjectAcl|ecr:PutImage|ssm:PutParameter/);
  const attachments = statement('Attachments');
  assert.match(attachments, /\$\{local\.attachments_prefix\}\*/);
  assert.match(attachments, /s3:ResourceAccount/);
  assert.match(statement('AttachmentsResetListing'), /variable = "s3:prefix"/);
  assert.match(statement('Releases'), /\$\{aws_s3_bucket\.deploy\.arn\}\/releases\/\*/);
  assert.match(statement('EcrPull'), /resources = \[for repository in aws_ecr_repository\.image : repository\.arn\]/);
  assert.match(statement('AttachmentsKey'), /resources = \[aws_kms_key\.attachments\.arn\]/);
});

test('images are immutable, scanned and pruned; settings are SSM parameters, and no secret is in Terraform', () => {
  const repository = resource('aws_ecr_repository', 'image');
  assert.match(repository, /image_tag_mutability = "IMMUTABLE"/);
  assert.match(repository, /scan_on_push = true/);
  assert.match(stack, /repositories = \["idambox-backend", "idambox-csrm", "idambox-lms", "idambox-midpoint"\]/);
  assert.match(resource('aws_ssm_parameter', 'config'), /type\s+= "String"/);
  assert.doesNotMatch(code, /SecureString|random_password/);
});

const sha = 'a'.repeat(40);
const hash = `$2a$14$${'a'.repeat(53)}`;
const example = await read('docker/showcase/showcase.env.example');

function demoParameters() {
  const generated = parseEnv(renderEnv(example));
  const parameters = [...generated].filter(([key]) => !['IDAMBOX_STACK', 'IDAMBOX_DOMAIN'].includes(key))
    .map(([key, value]) => [`/idambox/demo/secrets/${key}`, value]);
  parameters.push(['/idambox/demo/config/IDAMBOX_REGISTRY', '000000000000.dkr.ecr.ap-southeast-2.amazonaws.com'],
    ['/idambox/demo/config/IDAMBOX_PRIVATE_S3_BUCKET', 'idambox-demo-attachments-000000000000'],
    ['/idambox/demo/config/IDAMBOX_PRIVATE_S3_REGION', 'ap-southeast-2'],
    ['/idambox/demo/config/IDAMBOX_PRIVATE_S3_KMS_KEY_ID', 'arn:aws:kms:ap-southeast-2:000000000000:key/x'],
    ['/idambox/demo/secrets/CONSOLE_GATE_USER', 'presenter'],
    ['/idambox/demo/secrets/CONSOLE_GATE_PASSWORD', 'gate-password'],
    ['/idambox/demo/secrets/CONSOLE_GATE_HASH', hash],
    ['/idambox/demo/config/CSRM_AI_PROVIDER', 'openai-compatible']);
  for (const role of ['ASSESSMENT', 'QUESTIONNAIRE']) {
    parameters.push([`/idambox/demo/config/CSRM_AI_${role}_BASE_URL`, 'https://api.openai.com/v1'],
      [`/idambox/demo/config/CSRM_AI_${role}_MODEL`, 'model'], [`/idambox/demo/secrets/CSRM_AI_${role}_API_KEY`, 'sk-test']);
  }
  return parameters;
}

test('the demo env file comes from SSM, keeps the SCIM token, quotes the hash and leaves the gate password out', () => {
  const parameters = demoParameters();
  const text = renderDemoEnv(example, { parameters, imageTag: sha, previous: new Map([['MIDPOINT_SCIM_TOKEN', 'idb_scim_v1.kept']]) });
  const env = parseEnv(text);
  assert.deepEqual(assertSettings(env), { stack: 'demo', domain: 'demo.bproton.com' });
  assert.equal(env.get('MIDPOINT_SCIM_TOKEN'), 'idb_scim_v1.kept');
  assert.equal(env.get('IDAMBOX_IMAGE_TAG'), sha);
  assert.ok(text.includes(`CONSOLE_GATE_HASH='${hash}'\n`));
  assert.equal(env.get('CONSOLE_GATE_HASH'), hash);
  assert.equal(env.has('CONSOLE_GATE_PASSWORD'), false);
  assert.doesNotMatch(text, /=change-me/);
  for (const flag of ['IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION', 'IDAMBOX_KEYCLOAK_PROVISIONING', 'CSRM_AUTH_OIDC_ENABLED', 'LMS_AUTH_OIDC_ENABLED']) assert.equal(env.get(flag), 'true');
});

test('the demo env file refuses missing or unsafe settings, naming the variable only', () => {
  const parameters = demoParameters();
  const render = (extra = [], drop = null) => renderDemoEnv(example,
    { parameters: [...parameters.filter(([name]) => !drop || !name.endsWith(`/${drop}`)), ...extra], imageTag: sha });
  assert.throws(() => render([], 'CSRM_AI_ASSESSMENT_API_KEY'), /CSRM_AI_ASSESSMENT_API_KEY/);
  assert.throws(() => render([], 'CONSOLE_GATE_HASH'), /CONSOLE_GATE_HASH/);
  assert.throws(() => render([], 'IDAMBOX_PRIVATE_S3_KMS_KEY_ID'), /IDAMBOX_PRIVATE_S3_KMS_KEY_ID/);
  assert.throws(() => renderDemoEnv(example, { parameters, imageTag: 'latest' }), /full git SHA/);
  assert.throws(() => render([['/idambox/demo/config/CSRM_AI_DATA_CLASSIFICATION_CEILING', 'Confidential']]), /Internal/);
  assert.throws(() => render([['/idambox/demo/config/CSRM_AI_PROVIDER', 'deterministic']]), /openai-compatible/);
  assert.throws(() => render([['/idambox/demo/config/CSRM_AI_ASSESSMENT_BASE_URL', 'http://x']]), /https/);
  assert.throws(() => render([['/idambox/demo/secrets/X', "it's"]]), /cannot carry/);
  assert.throws(() => render([['/idambox/demo/secrets/lower', 'x']]), /env name/);
  assert.throws(() => render([['/idambox/demo/secrets/CONSOLE_GATE_HASH', 'plain']]), /bcrypt/);
});

test('secrets fill only what SSM lacks, and the gate password and hash travel together', () => {
  const names = (...keys) => keys.map(key => `/idambox/demo/secrets/${key}`);
  assert.deepEqual(planSecrets(['A', 'B'], []), { keys: ['A', 'B'], gate: true });
  assert.deepEqual(planSecrets(['A', 'B'], names('A', 'CONSOLE_GATE_PASSWORD', 'CONSOLE_GATE_HASH')), { keys: ['B'], gate: false });
  assert.deepEqual(planSecrets(['A'], names('A', 'CONSOLE_GATE_PASSWORD')), { keys: [], gate: true });
  assert.deepEqual(planSecrets(['A'], names('A', 'CONSOLE_GATE_PASSWORD', 'CONSOLE_GATE_HASH'), { force: true }), { keys: ['A'], gate: true });
  const ai = aiParameters({ model: 'm', key: 'sk-test-0123456789abcdefghij' });
  assert.deepEqual(ai.filter(({ Type }) => Type === 'SecureString').map(({ Name }) => Name),
    names('CSRM_AI_ASSESSMENT_API_KEY', 'CSRM_AI_QUESTIONNAIRE_API_KEY'));
  assert.ok(ai.every(({ Type, Value }) => Type === 'SecureString' || Value !== 'sk-test-0123456789abcdefghij'));
  assert.throws(() => aiParameters({ model: 'm', key: '' }), /empty/);
  assert.throws(() => aiParameters({ model: 'm', key: '[200~sk-proj-abcdefghijklmnopqrstuvwxyz' }), /characters an API key does not/);
  assert.equal(aiParameters({ model: 'm', key: 'sk-proj-abc_DEF-123.ghijklmnopqrst' }).length, 7);
  assert.throws(() => aiParameters({ model: 'm', key: 'k', baseUrl: 'http://x' }), /https/);
});

test('pushes use the temporary config and reach the daemon the current context names', () => {
  const desktop = 'unix:///Users/someone/.docker/run/docker.sock';
  const pushEnv = pushEnvironment({ PATH: '/bin', DOCKER_CONTEXT: 'desktop-linux' }, { dockerConfig: '/tmp/cfg', endpoint: desktop });
  assert.deepEqual(pushEnv, { PATH: '/bin', DOCKER_CONFIG: '/tmp/cfg', DOCKER_HOST: desktop });
  // A DOCKER_HOST the caller set wins over the context, as Docker itself does.
  assert.equal(pushEnvironment({ DOCKER_HOST: 'tcp://builder:2376' }, { dockerConfig: '/tmp/cfg', endpoint: desktop }).DOCKER_HOST, 'tcp://builder:2376');
  // No endpoint leaves Docker's own default.
  assert.equal('DOCKER_HOST' in pushEnvironment({}, { dockerConfig: '/tmp/cfg', endpoint: '' }), false);
});

test('the deployment script unpacks a release once and runs only a full SHA', () => {
  const script = deployScript({ sha, bucket: 'idambox-demo-deploy-000000000000', region: 'ap-southeast-2' }).join('\n');
  assert.ok(script.startsWith('set -euo pipefail\nexport HOME=/root\n'));
  assert.ok(script.includes(`s3://idambox-demo-deploy-000000000000/releases/${sha}.tar.gz`));
  assert.ok(script.includes('ln -sfn "$release" "$base/current"'));
  assert.ok(script.endsWith(`node infra/demo/instance.mjs deploy ${sha}`));
  assert.throws(() => deployScript({ sha: 'HEAD', bucket: 'b-1', region: 'ap-southeast-2' }), /SHA/);
  assert.throws(() => deployScript({ sha, bucket: 'x; rm -rf /', region: 'ap-southeast-2' }), /bucket/);
  assert.ok(showcaseScript('reset').at(-1) === 'SHOWCASE_ENV_FILE=/opt/idambox/demo.env node docker/showcase/showcase.mjs reset');
  assert.throws(() => showcaseScript('secrets'), /not run on the instance/);
  assert.equal(imageRef('r', 'idambox-csrm', sha), `r/idambox-csrm:${sha}`);
});

test('the demo edge gates the consoles, publishes 80 and 443, and keeps SCIM off the edge', async () => {
  const caddy = await read('docker/showcase/Caddyfile.demo');
  const overlay = await read('docker/docker-compose.demo.yaml');
  const site = (name) => caddy.match(new RegExp(`^${name}\\.\\{\\$IDAMBOX_DOMAIN\\} \\{\\n([\\s\\S]*?)^\\}`, 'm'))[1];
  assert.match(site('midpoint'), /import gated_proxy midpoint_server:8080/);
  assert.match(site('mail'), /import gated_proxy mailpit:8025/);
  // A console behind the gate never sees the gate's credentials.
  assert.match(caddy, /\(gated_proxy\) \{\n\s*import console_gate\n\s*reverse_proxy \{args\[0\]\} \{\n\s*header_up -Authorization/);
  assert.doesNotMatch(site('csrm'), /gate/);
  assert.match(site('lms'), /reverse_proxy idambox-lms:3001/);
  assert.doesNotMatch(site('lms'), /gate/);
  // docker/showcase/tests/edge.container.mjs sends requests through this file; these lines only guard its shape.
  assert.match(site('api'), /@refused path \/scim \/scim\/\* \/admin\/register-admin \/admin\/register-admin\/\*\n\s*handle @refused \{\n\s*respond 404/);
  assert.match(site('api'), /import admin_gate idambox-backend:1337 .*\/admin\/login /);
  assert.match(site('auth'), /import admin_gate keycloak:8080 \/realms\/master \/realms\/master\/\*/);
  for (const name of ['csrm', 'lms', 'auth', 'api']) assert.match(site(name), /request_body/, name);
  // Only an admin console's own Bearer calls pass the gate under /admin; the console checks the token.
  assert.match(caddy, /@admin_ui \{\n\s*path \/admin \/admin\/\*\n\s*not header Authorization "Bearer \*"\n\s*\}\n\s*handle @admin_ui \{\n\s*import gated_proxy \{args\[0\]\}/);
  assert.doesNotMatch(caddy, /tls internal/);
  for (const service of ['edge', 'keycloak', 'midpoint_server', 'idambox-backend', 'idambox-csrm', 'idambox-lms', 'mailpit', 'backend_data', 'midpoint_data', 'clamav']) {
    assert.match(overlay, new RegExp(`\\n  ${service}:\\n    restart: \\*restart`), service);
  }
  assert.match(overlay, /- "80:80"\n\s*- "443:443"/);
  assert.match(overlay, /IDAMBOX_PRIVATE_STORAGE: s3/);
  for (const image of ['idambox-backend', 'idambox-csrm', 'idambox-lms', 'idambox-midpoint']) {
    assert.ok(overlay.includes(`image: \${IDAMBOX_REGISTRY:?}/${image}:\${IDAMBOX_IMAGE_TAG:?}`), image);
  }
  const local = await read('docker/docker-compose.local.yaml');
  assert.ok(local.includes('IDAMBOX_SCIM_URL: http://idambox-backend:1337/scim/v2'));
  assert.ok(local.includes('IDAMBOX_TRUST_PROXY: "true"'));
  assert.ok(local.includes('./showcase/clamd.conf:/etc/clamav/clamd.conf:ro'));
  const clamd = await read('docker/showcase/clamd.conf');
  for (const line of ['StreamMaxLength 30M', 'MaxFileSize 30M', 'MaxScanSize 256M', 'AlertExceedsMax yes']) assert.match(clamd, new RegExp(`^${line}$`, 'm'));
});

test('only the backend\'s fixed address passes the metadata guard', async () => {
  const overlay = await read('docker/docker-compose.demo.yaml');
  assert.deepEqual(overlay.match(/ipv4_address: (\S+)/g), [`ipv4_address: ${METADATA_CLIENT}`]);
  assert.match(overlay, new RegExp(`\\n  idambox-backend:\\n(?: {4}.*\\n)*? {8}ipv4_address: ${METADATA_CLIENT.replaceAll('.', '\\.')}\\n`));
  assert.match(overlay, /subnet: 172\.30\.254\.0\/24\n\s+ip_range: 172\.30\.254\.128\/25/);
  const unit = metadataGuardUnit();
  assert.ok(unit.includes(`! -s ${METADATA_CLIENT}/32 -j DROP`));
  assert.match(unit, /Before=docker\.service/);
  assert.throws(() => metadataGuardUnit('x; reboot'), /IPv4/);
});

test('the edge and the password hash use the same Caddy', async () => {
  const local = await read('docker/docker-compose.local.yaml');
  assert.deepEqual(new Set([...local.matchAll(/image: (caddy:\S+)/g)].map(([, image]) => image)), new Set([CADDY_IMAGE]));
});

test('no resource or data block is declared twice across the stack', () => {
  const blocks = [...code.matchAll(/^(resource|data) "([^"]+)" "([^"]+)"/gm)].map(([, kind, type, name]) => `${kind}.${type}.${name}`);
  assert.deepEqual(blocks.filter((block, index) => blocks.indexOf(block) !== index), []);
});
