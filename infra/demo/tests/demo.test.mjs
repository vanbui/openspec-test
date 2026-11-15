// Static guardrails for the demo's Terraform stack, and the instance commands' logic. No AWS needed:
//   node --test infra/demo/tests/demo.test.mjs
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { caaAllows, checkDns, describeInstance, ec2Args, HOSTNAMES, INSTANCE_FILTERS, parseCommand, parseDohCaa, pickInstance,
  relevantCaa } from '../lib.mjs';

const read = (file) => readFile(new URL(`../../../${file}`, import.meta.url), 'utf8');
const tfFiles = async (dir) => (await readdir(new URL(`../../../${dir}`, import.meta.url))).filter(name => name.endsWith('.tf'));
const stack = (await Promise.all((await tfFiles('infra/demo')).map(name => read(`infra/demo/${name}`)))).join('\n');
const stateStack = await read('infra/demo/state/main.tf');
const userData = await read('infra/demo/user-data.sh');

// The body of one resource block, up to the next top-level block.
function resource(type, name, source = stack) {
  const match = source.match(new RegExp(`^resource "${type}" "${name}" \\{\\n([\\s\\S]*?)^\\}`, 'm'));
  assert.ok(match, `resource ${type}.${name}`);
  return match[1];
}

test('the state lives in S3 with S3-native locking, in a bucket that is private, versioned and encrypted', () => {
  assert.match(stack, /backend "s3" \{[^}]*use_lockfile = true/);
  assert.match(stack, /required_version = ">= 1\.10"/);
  assert.match(resource('aws_s3_bucket_versioning', 'state', stateStack), /status = "Enabled"/);
  assert.match(resource('aws_s3_bucket_server_side_encryption_configuration', 'state', stateStack), /sse_algorithm/);
  const block = resource('aws_s3_bucket_public_access_block', 'state', stateStack);
  for (const flag of ['block_public_acls', 'block_public_policy', 'ignore_public_acls', 'restrict_public_buckets']) {
    assert.match(block, new RegExp(`${flag}\\s+= true`), flag);
  }
  assert.match(stateStack, /aws:SecureTransport/);
  assert.match(resource('aws_s3_bucket', 'state', stateStack), /prevent_destroy = true/);
});

test('the stack builds its own VPC and refers to no existing network', () => {
  assert.match(resource('aws_vpc', 'demo'), /cidr_block\s+= var\.vpc_cidr/);
  assert.doesNotMatch(stack + stateStack, /vpc-[0-9a-f]{8}|data "aws_vpc"|data "aws_subnet"|aws_nat_gateway/);
  assert.match(resource('aws_instance', 'demo'), /subnet_id\s+= aws_subnet\.public\.id/);
});

test('only ports 80 and 443 are open, and there is no SSH', () => {
  const ingress = [...stack.matchAll(/^resource "aws_vpc_security_group_ingress_rule" "(\w+)" \{\n([\s\S]*?)^\}/gm)];
  const ports = ingress.map(([, , body]) => {
    const from = body.match(/from_port\s+= (\d+)/)[1];
    const to = body.match(/to_port\s+= (\d+)/)[1];
    assert.equal(from, to);
    assert.match(body, /ip_protocol\s+= "tcp"/);
    return Number(from);
  }).sort((a, b) => a - b);
  assert.deepEqual(ports, [80, 443]);
  assert.doesNotMatch(stack, /\bingress \{|aws_security_group_rule|key_name|aws_key_pair|\b22\b/);
  assert.match(resource('aws_instance', 'demo'), /vpc_security_group_ids = \[aws_security_group\.edge\.id\]/);
  assert.doesNotMatch(resource('aws_default_security_group', 'demo'), /ingress|egress/);
});

test('the instance is reached through Session Manager, with IMDSv2 and an encrypted volume', () => {
  assert.match(stack, /"ssmmessages:OpenDataChannel"/);
  assert.match(stack, /"ssm:UpdateInstanceInformation"/);
  const code = stack.split('\n').filter(line => !line.trimStart().startsWith('#')).join('\n');
  assert.doesNotMatch(code, /AmazonSSMManagedInstanceCore|"ssm:\*"|aws_iam_role_policy_attachment|"\*:\*"|"s3:\*"\s*\]\s*\n\s*resources\s*= \["\*"\]/);
  // Parameters are read only under the demo's own path (05-CONTEXT D-04).
  const reads = code.match(/sid = "DemoParameters"[\s\S]*?\n {2}\}/)[0];
  assert.match(reads, /parameter\$\{local\.parameter_path\}\/\*/);
  assert.equal((code.match(/ssm:GetParameter/g) ?? []).length, 3);
  const instance = resource('aws_instance', 'demo');
  assert.match(instance, /http_tokens\s+= "required"/);
  // 2, so the backend container can reach the role for S3 (D-08).
  assert.match(instance, /http_put_response_hop_limit = 2/);
  assert.match(instance, /cpu_credits = var\.cpu_credits/);
  assert.match(stack, /variable "cpu_credits" \{[^}]*default\s+= "standard"/);
  assert.match(resource('aws_subnet', 'public'), /availability_zone = var\.availability_zone/);
  assert.match(instance, /encrypted\s+= true/);
  assert.match(instance, /ignore_changes = \[ami\]/);
  assert.match(stack, /al2023-ami-kernel-default-x86_64/);
  assert.match(stack, /default\s+= "t3\.large"/);
});

test('user-data installs a checksum-pinned Compose and holds no secret', () => {
  assert.match(userData, /^#!\/bin\/bash\n/);
  assert.match(userData, /^set -euo pipefail$/m);
  assert.match(userData, /COMPOSE_VERSION=v\d+\.\d+\.\d+\n/);
  assert.match(userData, /COMPOSE_SHA256=[0-9a-f]{64}\n/);
  assert.match(userData, /sha256sum --check --strict/);
  // It waits for the Elastic IP's route out before it downloads anything.
  assert.ok(userData.indexOf('https://github.com;') < userData.indexOf('dnf install'));
  assert.match(userData, /curl -fsSL --retry 5/);
  assert.doesNotMatch(userData, /\r/);
  const commands = userData.split('\n').filter(line => !line.trimStart().startsWith('#')).join('\n');
  assert.doesNotMatch(commands, /password|secret|token|AKIA/i);
});

test('the instance stops at 7pm Sydney time, and the scheduler may stop only it', () => {
  assert.match(stack, /default\s+= "cron\(0 19 \* \* \? \*\)"/);
  assert.match(stack, /default\s+= "Australia\/Sydney"/);
  const schedule = resource('aws_scheduler_schedule', 'nightly_stop');
  assert.match(schedule, /schedule_expression\s+= var\.stop_schedule/);
  assert.match(schedule, /schedule_expression_timezone = var\.stop_time_zone/);
  assert.match(schedule, /arn\s+= "arn:aws:scheduler:::aws-sdk:ec2:stopInstances"/);
  assert.match(stack, /actions\s+= \["ec2:StopInstances"\]\n\s+resources = \[aws_instance\.demo\.arn\]/);
});

test('the budget alerts above US$100 a month, and every resource carries the demo tags', () => {
  const budget = resource('aws_budgets_budget', 'account');
  assert.match(budget, /budget_type\s+= "COST"/);
  assert.match(budget, /time_unit\s+= "MONTHLY"/);
  assert.match(budget, /notification_type\s+= "ACTUAL"/);
  assert.match(stack, /variable "monthly_budget_usd" \{[^}]*default\s+= 100\n/);
  for (const source of [stack, stateStack]) {
    assert.match(source, /default_tags \{\n\s+tags = \{\n\s+Project\s+= "idambox"\n\s+Environment = "demo"/);
  }
  assert.match(resource('aws_ce_cost_allocation_tag', 'project'), /count = var\.activate_cost_allocation_tag \? 1 : 0/);
});

test('nothing personal or secret is committed in the examples', async () => {
  const tfvars = await read('infra/demo/terraform.tfvars.example');
  assert.match(tfvars, /budget_alert_emails = \["operator@example\.com"\]/);
  const backend = await read('infra/demo/backend.hcl.example');
  assert.match(backend, /idambox-demo-tfstate-000000000000/);
  assert.doesNotMatch(stack + stateStack, /622632429688|@bproton|@gmail/);
});

test('the commands take one known command and only their own options', () => {
  assert.equal(parseCommand(['start']).command, 'start');
  assert.equal(parseCommand(['dns']).command, 'dns');
  assert.throws(() => parseCommand([]), /usage/);
  assert.throws(() => parseCommand(['destroy']), /usage/);
  assert.throws(() => parseCommand(['stop', '--force']), /no arguments/);
  assert.deepEqual(parseCommand(['secrets', '--force']).options, { force: true });
  assert.throws(() => parseCommand(['deploy', '--force']), /does not take --force/);
  assert.deepEqual(parseCommand(['deploy', 'HEAD~1']).args, ['HEAD~1']);
  assert.throws(() => parseCommand(['deploy', 'a', 'b']), /does not take b/);
  assert.deepEqual(parseCommand(['ai', '--model', 'm', '--base-url', 'https://x/v1']).options, { model: 'm', baseUrl: 'https://x/v1' });
  assert.throws(() => parseCommand(['ai']), /--model/);
  assert.throws(() => parseCommand(['ai', '--model']), /does not take --model/);
  assert.deepEqual(parseCommand(['scenarios', '--headed', '--grep', 'Access']).args, ['--headed', '--grep', 'Access']);
  assert.deepEqual(ec2Args('stop-instances', 'ap-southeast-2', ['--instance-ids', 'i-1']),
    ['ec2', 'stop-instances', '--instance-ids', 'i-1', '--region', 'ap-southeast-2', '--output', 'json']);
  assert.ok(INSTANCE_FILTERS.includes('Name=tag:Environment,Values=demo'));
});

test('exactly one tagged instance is acted on, never a guess', () => {
  const one = { InstanceId: 'i-1', State: { Name: 'stopped' }, InstanceType: 't3.large', PublicIpAddress: '203.0.113.7' };
  const instance = pickInstance({ Reservations: [{ Instances: [one] }] });
  assert.deepEqual(instance, { id: 'i-1', state: 'stopped', type: 't3.large', publicIp: '203.0.113.7' });
  assert.equal(describeInstance(instance), 'i-1 (t3.large) is stopped, at 203.0.113.7');
  assert.throws(() => pickInstance({ Reservations: [] }), /no demo instance/);
  assert.throws(() => pickInstance({ Reservations: [{ Instances: [one] }, { Instances: [{ ...one, InstanceId: 'i-2' }] }] }), /2 instances.*i-1, i-2/);
});

test('the CAA check climbs to the first record set and reads the issuer before its parameters', async () => {
  const records = { 'bproton.com': [{ critical: 0, issue: 'letsencrypt.org' }, { critical: 0, iodef: 'mailto:x@example.com' }] };
  const lookup = async (name) => records[name] ?? [];
  assert.deepEqual(await relevantCaa('csrm.demo.bproton.com', lookup), { name: 'bproton.com', records: records['bproton.com'] });
  assert.deepEqual(await relevantCaa('csrm.demo.example.org', lookup), { name: null, records: [] });
  assert.equal(caaAllows(records['bproton.com']), true);
  assert.equal(caaAllows([]), true);
  assert.equal(caaAllows([{ critical: 0, iodef: 'mailto:x@example.com' }]), true);
  assert.equal(caaAllows([{ critical: 0, issue: 'amazon.com' }]), false);
  assert.equal(caaAllows([{ critical: 0, issue: ';' }]), false);
  assert.equal(caaAllows([{ critical: 0, ISSUE: 'LetsEncrypt.org' }]), true);
  assert.equal(caaAllows([{ critical: 0, issuewild: 'amazon.com' }]), true);
});

test('the CAA check fails closed on pinned accounts, other validation methods and unknown critical tags', () => {
  assert.equal(caaAllows([{ critical: 0, issue: 'letsencrypt.org; accounturi=https://acme-v02.api.letsencrypt.org/acme/acct/1' }]), false);
  assert.equal(caaAllows([{ critical: 0, issue: 'letsencrypt.org; validationmethods=dns-01' }]), false);
  assert.equal(caaAllows([{ critical: 0, issue: 'letsencrypt.org; validationmethods=dns-01,http-01' }]), true);
  assert.equal(caaAllows([{ critical: 0, issue: 'amazon.com; accounturi=x' }, { critical: 0, issue: 'letsencrypt.org' }]), true);
  assert.equal(caaAllows([{ critical: 128, tbs: 'x' }, { critical: 0, issue: 'letsencrypt.org' }]), false);
  assert.equal(caaAllows([{ critical: 0, tbs: 'x' }, { critical: 0, issue: 'letsencrypt.org' }]), true);
});

test('the DNS check passes only when every hostname resolves to the Elastic IP alone', async () => {
  const expectedIp = '203.0.113.7';
  const resolveCaa = async () => [];
  const notFound = Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
  const ready = await checkDns({ expectedIp, resolveCaa, resolve4: async () => [expectedIp] });
  assert.equal(ready.ok, true);
  assert.equal(ready.lines.length, HOSTNAMES.length);
  const missing = await checkDns({ expectedIp, resolveCaa, resolve4: async (name) => {
    if (name.startsWith('mail.')) throw notFound;
    return [expectedIp];
  } });
  assert.equal(missing.ok, false);
  assert.match(missing.lines.find(line => line.includes('mail.')), /^FAIL mail\.demo\.bproton\.com -> nothing \(expected 203\.0\.113\.7\)/);
  const extra = await checkDns({ expectedIp, resolveCaa, resolve4: async () => [expectedIp, '198.51.100.1'] });
  assert.equal(extra.ok, false);
  const blocked = await checkDns({ expectedIp, resolve4: async () => [expectedIp],
    resolveCaa: async (name) => (name === 'bproton.com' ? [{ critical: 0, issue: 'digicert.com' }] : []) });
  assert.equal(blocked.ok, false);
  assert.match(blocked.lines[0], /CAA on bproton\.com blocks letsencrypt\.org/);
  await assert.rejects(checkDns({ expectedIp, resolveCaa, resolve4: async () => {
    throw Object.assign(new Error('timeout'), { code: 'ETIMEOUT' });
  } }), /timeout/);
});

test('CAA records over HTTPS are read in presentation and generic form, and none is an empty set', () => {
  assert.deepEqual(parseDohCaa({ Status: 0, Authority: [{ type: 6, data: 'ns. host. 1 2 3 4 5' }] }), []);
  assert.deepEqual(parseDohCaa({ Status: 3 }), []);
  assert.deepEqual(parseDohCaa({ Status: 0, Answer: [
    { type: 5, data: 'target.example.' },
    { type: 257, data: '0 issue "letsencrypt.org"' },
    { type: 257, data: '128 ISSUEWILD "pki.goog; cansignhttpexchanges=yes"' },
  ] }), [{ critical: 0, issue: 'letsencrypt.org' }, { critical: 128, issuewild: 'pki.goog; cansignhttpexchanges=yes' }]);
  const hex = Buffer.from([0, 5, ...Buffer.from('issueletsencrypt.org')]).toString('hex');
  assert.deepEqual(parseDohCaa({ Status: 0, Answer: [{ type: 257, data: `\\# 22 ${hex}` }] }), [{ critical: 0, issue: 'letsencrypt.org' }]);
  assert.throws(() => parseDohCaa({ Status: 2 }), /status 2/);
  assert.throws(() => parseDohCaa({ Status: 0, Answer: [{ type: 257, data: 'garbled' }] }), /cannot read/);
});
