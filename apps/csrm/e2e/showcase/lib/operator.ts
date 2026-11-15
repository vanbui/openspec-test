import { execFileSync, type ExecFileSyncOptionsWithStringEncoding } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { REPOSITORY_ROOT, requiredSecret, type Target } from './targets';

/**
 * What a presenter's browser cannot do, behind one seam (03-CONTEXT D-04): the HR Identity Source, midPoint's HR
 * task, and the IdamBox User as SCIM returns it. Locally these run in the showcase's containers, by their fixed
 * names. On the Demo environment the same actions run on its instance over SSM Run Command (05-CONTEXT D-12).
 */
export type ScimUser = {
  userName: string;
  active: boolean;
  title?: string;
  'urn:ietf:params:scim:schemas:extension:enterprise:2.0:User'?: { employeeNumber?: string; department?: string };
};

export type Operator = {
  readHrSnapshot(): string;
  publishHrSnapshot(snapshot: string): void;
  runHrLiveSync(): void;
  findUser(userName: string): ScimUser | null;
};

const MIDPOINT = 'midpoint';
/** A hung `docker exec` would block the worker, where no Playwright timeout can reach it. */
const EXEC = { encoding: 'utf8', timeout: 60_000 } as const;
const HR_LIVE_SYNC_TASK = '11000000-0000-4000-8000-000000000300';
const USERNAME = /^[a-z0-9._-]{1,64}$/;

// Credentials reach curl from a shell builtin on stdin inside the container, never through a process's arguments.
const scimCurl = (args: string) => `printf 'header = "Authorization: Bearer %s"\\n' "$MIDPOINT_SCIM_TOKEN" | curl --max-time 30 -K - ${args}`;
const adminCurl = (args: string) => `printf 'user = "administrator:%s"\\n' "$MP_SET_midpoint_administrator_initialPassword" | curl --max-time 30 -K - ${args}`;
const FIND_USER = scimCurl('-sS -G --data-urlencode "filter=userName eq \\"$0\\"" "$IDAMBOX_SCIM_URL/Users"');
const RUN_HR_LIVE_SYNC = adminCurl(`-sS -o /dev/null -w "%{http_code}" -X POST http://localhost:8080/midpoint/ws/rest/tasks/${HR_LIVE_SYNC_TASK}/run`);

function inMidpoint(script: string, ...args: string[]): string {
  return execFileSync('docker', ['exec', MIDPOINT, 'sh', '-c', script, ...args], { ...EXEC, stdio: ['ignore', 'pipe', 'pipe'] });
}

function parseScimList(body: string, userName: string): ScimUser | null {
  const list = JSON.parse(body) as { totalResults?: number; Resources?: ScimUser[] };
  if (list.totalResults === 0) return null;
  if (list.totalResults !== 1 || list.Resources?.[0]?.userName !== userName) throw new Error('showcase: SCIM gave an unexpected answer');
  return list.Resources[0];
}

function assertSyncAnswer(answer: string): void {
  if (!/^2\d\d$/.test(answer)) throw new Error(`showcase: midPoint answered the HR live sync with ${answer || 'nothing'}`);
}

let stackChecked = false;
/** The development infrastructure uses the same container name, so act only on the local showcase's, as reset does. */
function assertShowcaseContainer(): void {
  if (stackChecked) return;
  const label = execFileSync('docker', ['inspect', '--format', '{{index .Config.Labels "io.idambox.stack"}}', MIDPOINT], EXEC).trim();
  if (label !== 'local') throw new Error('showcase: the midpoint container does not belong to the local showcase; start it with showcase.mjs');
  stackChecked = true;
}

export const localOperator: Operator = {
  readHrSnapshot() {
    assertShowcaseContainer();
    return execFileSync('docker', ['exec', MIDPOINT, 'cat', '/opt/midpoint/var/hr/hr.csv'], EXEC);
  },

  publishHrSnapshot(snapshot) {
    // Through the operator's own script, so the snapshot is validated exactly as a hand-published one is.
    assertShowcaseContainer();
    const directory = mkdtempSync(path.join(tmpdir(), 'showcase-hr-'));
    try {
      const file = path.join(directory, 'hr.csv');
      writeFileSync(file, snapshot, { mode: 0o600 });
      execFileSync('bash', ['docker/midpoint/hr-publish.sh', file.replaceAll('\\', '/')], { cwd: REPOSITORY_ROOT, stdio: 'pipe', timeout: 60_000 });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  },

  runHrLiveSync() {
    assertShowcaseContainer();
    assertSyncAnswer(inMidpoint(RUN_HR_LIVE_SYNC).trim());
  },

  findUser(userName) {
    if (!USERNAME.test(userName)) throw new Error('showcase: not a username');
    assertShowcaseContainer();
    return parseScimList(inMidpoint(FIND_USER, userName), userName);
  },
};

/** One single-quoted shell word. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

const DEMO_RELEASE = '/opt/idambox/current';
/** Every demo action first proves the container belongs to the Demo environment, as the local ones do. */
const DEMO_GUARD = `[ "$(docker inspect --format '{{index .Config.Labels "io.idambox.stack"}}' ${MIDPOINT})" = demo ] `
  + `|| { echo 'showcase: the midpoint container does not belong to the Demo environment' >&2; exit 1; }`;

export type DemoAction = 'read' | 'publish' | 'sync' | 'find';

/** The commands Run Command runs as root on the Demo instance for one action. Pure, so it is tested without AWS. */
export function demoCommands(action: DemoAction, argument = ''): string[] {
  const inContainer = (script: string, ...args: string[]) => [`docker exec ${MIDPOINT} sh -c ${shellQuote(script)}`, ...args.map(shellQuote)].join(' ');
  const body: Record<DemoAction, string[]> = {
    read: [`docker exec ${MIDPOINT} cat /opt/midpoint/var/hr/hr.csv`],
    // Through the operator's own script in the deployed release, so the snapshot is validated as a hand-published one is.
    publish: [
      'work=$(mktemp -d)',
      `printf %s ${shellQuote(Buffer.from(argument, 'utf8').toString('base64'))} | base64 -d > "$work/hr.csv"`,
      `status=0; (cd ${DEMO_RELEASE} && bash docker/midpoint/hr-publish.sh "$work/hr.csv") || status=$?; rm -rf "$work"; exit $status`,
    ],
    sync: [inContainer(RUN_HR_LIVE_SYNC)],
    find: [inContainer(FIND_USER, argument)],
  };
  return ['set -eu', DEMO_GUARD, ...body[action]];
}

const TERMINAL = ['Success', 'Failed', 'Cancelled', 'TimedOut', 'Cancelling', 'Undeliverable', 'Terminated', 'InvalidPlatform', 'AccessDenied'];
const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
type Invocation = { Status: string; StandardOutputContent: string; StandardErrorContent: string };

/**
 * The AWS CLI on Windows writes in the console's code page unless Python runs in UTF-8 mode, which turned the HR
 * snapshot's accents into U+FFFD and then failed on them. Every call here asks for UTF-8.
 */
const AWS_EXEC: ExecFileSyncOptionsWithStringEncoding = { ...EXEC, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONUTF8: '1' } };

/** Run Command on the Demo instance, waiting for it; the parameters go through an owner-only file. */
function onDemoInstance(commands: string[]): string {
  const instance = requiredSecret(process.env, 'SHOWCASE_INSTANCE_ID');
  const region = process.env.AWS_REGION ?? 'ap-southeast-2';
  const directory = mkdtempSync(path.join(tmpdir(), 'showcase-ssm-'));
  let commandId: string;
  try {
    const file = path.join(directory, 'parameters.json');
    writeFileSync(file, JSON.stringify({ commands, executionTimeout: ['120'] }), { mode: 0o600 });
    const sent = execFileSync('aws', ['ssm', 'send-command', '--region', region, '--instance-ids', instance, '--document-name', 'AWS-RunShellScript',
      '--comment', 'idambox showcase operator', '--parameters', `file://${file.replaceAll('\\', '/')}`, '--output', 'json'], AWS_EXEC);
    commandId = (JSON.parse(sent) as { Command: { CommandId: string } }).Command.CommandId;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  const deadline = Date.now() + 150_000;
  while (Date.now() < deadline) {
    pause(2_000);
    let answer: Invocation;
    try {
      answer = JSON.parse(execFileSync('aws', ['ssm', 'get-command-invocation', '--region', region, '--command-id', commandId, '--instance-id', instance,
        '--output', 'json'], AWS_EXEC)) as Invocation;
    } catch (error) {
      // Only a command Run Command has not registered yet is worth waiting for; anything else fails at once.
      const stderr = String((error as { stderr?: unknown }).stderr ?? '');
      if (/InvocationDoesNotExist/.test(stderr)) continue;
      throw new Error(`showcase: cannot read the Demo operator's command: ${stderr.trim().split(/\r?\n/).at(-1)?.slice(0, 300) ?? 'no detail'}`);
    }
    if (!TERMINAL.includes(answer.Status)) continue;
    if (answer.Status !== 'Success') {
      throw new Error(`showcase: the Demo operator's command ended ${answer.Status}: ${answer.StandardErrorContent.trim().slice(0, 300)}`);
    }
    return answer.StandardOutputContent;
  }
  throw new Error('showcase: the Demo operator\'s command did not finish in time');
}

export const demoOperator: Operator = {
  readHrSnapshot() {
    // Run Command keeps at most 24,000 characters of output; a cut snapshot must never be published back.
    const snapshot = onDemoInstance(demoCommands('read'));
    if (snapshot.length >= 24_000) throw new Error('showcase: the HR snapshot is too long to read over Run Command; reset the Demo environment');
    // A snapshot already holding U+FFFD lost characters on the way; publishing it back would make the loss permanent.
    if (snapshot.includes('�')) throw new Error('showcase: the HR snapshot holds damaged characters; reset the Demo environment');
    return snapshot;
  },
  publishHrSnapshot(snapshot) { onDemoInstance(demoCommands('publish', snapshot)); },
  runHrLiveSync() { assertSyncAnswer(onDemoInstance(demoCommands('sync')).trim()); },
  findUser(userName) {
    if (!USERNAME.test(userName)) throw new Error('showcase: not a username');
    return parseScimList(onDemoInstance(demoCommands('find', userName)), userName);
  },
};

export function operatorFor(target: Target): Operator {
  return target.name === 'local' ? localOperator : demoOperator;
}
