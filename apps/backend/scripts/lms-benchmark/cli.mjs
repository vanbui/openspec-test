#!/usr/bin/env node
/*
 * LMS go/no-go benchmark CLI (01-RUNBOOK.md). Commands: run, capture-web, report. Built-in modules and the
 * existing backend installation only. All generated state stays in apps/backend/.tmp/lms-benchmark/{run-id}.
 */
import { fork, spawn, execFileSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile, realpath } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { randomBytes } from 'node:crypto';
import { createRun, runPath, prepareRuntime, repositoryRoot, backendRoot, runsRoot, assertInside, digest, SYNTHETIC } from './catalogue.mjs';
import { protocol } from './measure.mjs';
import { generateReport, validateWebRecords, webRecordsOutsideFrozenSet } from './report.mjs';

const require = createRequire(import.meta.url);
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: repositoryRoot, encoding: 'utf8' }).trim();
const relative = (p) => path.relative(repositoryRoot, p).replaceAll('\\', '/');
export const REPORT_PATH = 'docs/performance/lms-go-no-go.md';
export const WEB_COMMAND = 'pnpm --filter @idambox/csrm test:e2e --project=desktop e2e/performance.spec.ts';

const SECRET_NAMES = ['APP_KEYS', 'ADMIN_JWT_SECRET', 'API_TOKEN_SALT', 'TRANSFER_TOKEN_SALT', 'ENCRYPTION_KEY', 'JWT_SECRET'];
/** Runtime flags recorded in the manifest; secrets are generated per child and never recorded. */
export const RUNTIME_FLAGS = Object.freeze({
  NODE_ENV: 'development', CSRM_ENVIRONMENT: 'development', CSRM_DEV_IDENTITY: 'true', IDAMBOX_APP_CSRM_ENABLED: 'true',
  HOST: '127.0.0.1', PORT: '0', DATABASE_CLIENT: 'sqlite', DATABASE_FILENAME: 'benchmark.sqlite',
  IDAMBOX_KEYCLOAK_PROVISIONING: 'false', IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: 'false', IDAMBOX_KEYCLOAK_SYNC_ENABLED: 'false',
  IDAMBOX_SEED_CORE: 'false', IDAMBOX_SEED_IAM: 'false', IDAMBOX_SEED_CSRM: 'false', IDAMBOX_SEED_LMS: 'false', IDAMBOX_APP_LMS_ENABLED: 'false',
  CSRM_DEV_API_TOKEN: '', CSRM_AI_PROVIDER: 'deterministic', CSRM_AI_DATA_CLASSIFICATION_CEILING: '', CSRM_AI_COMPLETION_TRANSCRIPT_DIAGNOSTICS: 'false',
  CSRM_AI_REQUEST_TIMEOUT_MS: '60000', CSRM_CORS_ALLOWED_ORIGINS: '', IDAMBOX_PRIVATE_STORAGE: 'local', CSRM_ATTACHMENT_SCANNER: 'development',
  STRAPI_DISABLE_UPDATE_NOTIFICATION: 'true', STRAPI_TELEMETRY_DISABLED: 'true', BROWSER: 'none', CI: 'true',
});
const OS_ALLOWLIST = ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'ComSpec', 'PATHEXT', 'SYSTEMDRIVE', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE'];

/**
 * The complete child environment. Nothing else is inherited: no application secrets, database settings,
 * cloud credentials, proxies or NODE_OPTIONS. Home, cache and temporary directories point into the runtime,
 * and environment-file loading points at a file that does not exist.
 */
export function runtimeEnvironment(runtime) {
  const env = Object.fromEntries(OS_ALLOWLIST.filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
  Object.assign(env, RUNTIME_FLAGS, {
    HOME: runtime, USERPROFILE: runtime, TEMP: path.join(runtime, 'tmp'), TMP: path.join(runtime, 'tmp'), TMPDIR: path.join(runtime, 'tmp'),
    XDG_CONFIG_HOME: runtime, XDG_CACHE_HOME: runtime, ENV_PATH: path.join(runtime, '.absent-env'),
    IDAMBOX_PRIVATE_LOCAL_DIR: path.join(runtime, 'private-files'),
  });
  for (const name of SECRET_NAMES) env[name] = name === 'APP_KEYS' ? `${randomBytes(24).toString('hex')},${randomBytes(24).toString('hex')}` : randomBytes(32).toString('hex');
  return env;
}

function sampleHostIdle(ms = 1000) {
  const totals = () => os.cpus().reduce((acc, cpu) => {
    const t = cpu.times;
    acc.idle += t.idle; acc.total += t.user + t.nice + t.sys + t.irq + t.idle;
    return acc;
  }, { idle: 0, total: 0 });
  const first = totals();
  return new Promise((resolve) => setTimeout(() => {
    const second = totals();
    const total = second.total - first.total;
    resolve({ at: new Date().toISOString(), windowMs: ms, idlePercent: total > 0 ? Math.round(((second.idle - first.idle) / total) * 1000) / 10 : null,
      freeMemoryBytes: os.freemem(), loadAverage: os.loadavg() });
  }, ms));
}

async function childRun(step, runtime, condition, mode, resultFile, adapter) {
  await mkdir(path.join(runtime, 'tmp'), { recursive: true });
  const logFile = path.join(runtime, `${step}.log`);
  const log = createWriteStream(logFile, { flags: 'wx' });
  const child = fork(path.join(scriptDirectory, 'runtime.mjs'), [step, runtime, condition, mode, resultFile, ...(adapter ? [adapter] : [])], {
    cwd: runtime, env: runtimeEnvironment(runtime), stdio: ['ignore', 'pipe', 'pipe', 'ipc'], execArgv: [],
  });
  let tail = '';
  const capture = (chunk) => { log.write(chunk); tail = (tail + chunk.toString()).slice(-6000); };
  child.stdout.on('data', capture);
  child.stderr.on('data', capture);
  let outcome;
  child.on('message', (message) => { outcome = message; });
  const abort = () => child.kill();
  process.once('SIGINT', abort);
  process.once('SIGTERM', abort);
  const limit = mode === 'full' ? 1_800_000 : 900_000;
  const timeout = setTimeout(abort, limit);
  const force = setTimeout(() => child.kill('SIGKILL'), limit + 15_000);
  try {
    const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
    if (code !== 0 || !outcome?.ok) {
      process.stderr.write(tail);
      throw new Error(`Disposable runtime ${step} failed (exit ${code}); log: ${relative(logFile)}`);
    }
    return outcome;
  } finally {
    clearTimeout(timeout); clearTimeout(force);
    process.removeListener('SIGINT', abort); process.removeListener('SIGTERM', abort);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await new Promise((resolve) => log.end(resolve));
  }
}

export function strapiCliPath() {
  // The package's exports map hides package.json; resolve its entry and walk to the package root's bin.
  let directory = path.dirname(require.resolve('@strapi/strapi'));
  while (path.basename(directory) !== 'strapi' || path.basename(path.dirname(directory)) !== '@strapi') {
    const parent = path.dirname(directory);
    if (parent === directory) throw new Error('Installed @strapi/strapi package root not found');
    directory = parent;
  }
  return path.join(directory, 'bin', 'strapi.js');
}

async function adminBuild(runtime) {
  const cli = strapiCliPath();
  const rssFile = path.join(runtime, 'build-rss.json');
  const preload = path.join(runtime, 'build-memory.cjs');
  await writeFile(preload, `const fs=require('node:fs');let peak=process.memoryUsage.rss();const t=setInterval(()=>{peak=Math.max(peak,process.memoryUsage.rss())},50);t.unref();process.on('exit',()=>{try{fs.writeFileSync(${JSON.stringify(rssFile)},JSON.stringify({peakRssMiB:Math.max(peak,process.memoryUsage.rss())/1048576}))}catch{}});\n`, { flag: 'wx' });
  const log = createWriteStream(path.join(runtime, 'build.log'), { flags: 'wx' });
  const start = performance.now();
  const child = spawn(process.execPath, ['--require', preload, cli, 'build'], { cwd: runtime, env: runtimeEnvironment(runtime), stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  const timer = setTimeout(() => child.kill(), 900_000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); }); } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await new Promise((resolve) => log.end(resolve));
  }
  const ms = performance.now() - start;
  let memory = {};
  try { memory = JSON.parse(await readFile(rssFile, 'utf8')); } catch { /* reported as an incomplete field */ }
  return {
    status: code === 0 ? 'success' : 'failed', exitCode: code, ms, peakRssMiB: memory.peakRssMiB ?? null,
    memoryDefinition: protocol.buildMemory, command: 'node --require <runtime>/build-memory.cjs <installed @strapi/strapi>/bin/strapi.js build',
    log: relative(path.join(runtime, 'build.log')),
  };
}

async function writeEvidence(manifest, file, value) {
  const text = `${JSON.stringify(value)}\n`;
  await writeFile(file, text, { flag: 'wx' });
  const entry = { path: relative(file), sha256: digest(text) };
  manifest.rawFiles.push(entry);
  return entry;
}

function sourceDigests() {
  const files = git('ls-files', '--cached', '--others', '--exclude-standard', '--', 'apps/backend/src', 'apps/backend/config',
    'apps/backend/types', 'apps/backend/database', 'apps/backend/package.json', 'apps/backend/tsconfig.json', 'apps/backend/scripts/lms-benchmark')
    .split('\n').filter(Boolean).sort();
  return files;
}

async function run(options) {
  const { stage, catalogue, mode, 'run-id': id } = options;
  if (!['before', 'after'].includes(stage) || !['base', 'synthetic', 'both'].includes(catalogue) || !['smoke', 'full'].includes(mode)) {
    throw new Error('Invalid --stage, --catalogue or --mode');
  }
  if (options['quiet-host'] !== undefined && options['quiet-host'] !== 'attested') throw new Error('--quiet-host accepts only "attested"');
  if (mode === 'full' && options['quiet-host'] !== 'attested') {
    throw new Error('A full run requires --quiet-host=attested, given only after every competing dev server, build, test and planning job has stopped');
  }
  if (stage === 'after' && !options.adapter) process.stderr.write('Note: no --adapter given; a scoped (three-argument) loader will be refused rather than guessed.\n');
  let adapter = null;
  if (options.adapter) {
    const file = await realpath(path.resolve(repositoryRoot, options.adapter));
    await assertInside(repositoryRoot, file);
    if (!file.endsWith('.mjs')) throw new Error('--adapter must be a repository .mjs module');
    adapter = { path: relative(file), url: pathToFileURL(file).href, sha256: digest(await readFile(file)) };
  }
  const root = await createRun(id);
  const command = ['node apps/backend/scripts/lms-benchmark/cli.mjs', ...process.argv.slice(2)].join(' ');
  const files = sourceDigests();
  const hashes = [];
  for (const file of files) hashes.push([file, digest(await readFile(path.join(repositoryRoot, file)))]);
  const backendPackage = JSON.parse(await readFile(path.join(backendRoot, 'package.json'), 'utf8'));
  const rootPackage = JSON.parse(await readFile(path.join(repositoryRoot, 'package.json'), 'utf8'));
  const cpus = os.cpus();
  const manifest = {
    version: 1, kind: 'lms-benchmark-run', id, stage, mode, catalogue, status: 'running', startedAt: new Date().toISOString(),
    revision: git('rev-parse', 'HEAD'), dirty: git('status', '--porcelain', '--untracked-files=normal').length > 0,
    treeDigest: digest(hashes), sourceFileCount: hashes.length,
    host: { cpu: cpus[0]?.model ?? null, logicalCpus: cpus.length, ramBytes: os.totalmem(), os: os.type(), release: os.release(), version: os.version?.() ?? null, architecture: os.arch() },
    versions: {
      node: process.version, pnpm: process.env.npm_config_user_agent ?? `${rootPackage.packageManager ?? 'unknown'} (packageManager field)`,
      backend: `@strapi/strapi ${backendPackage.dependencies?.['@strapi/strapi']}`, database: 'SQLite via better-sqlite3 (runtime sqlite_version() recorded per repetition)',
      betterSqlite3: backendPackage.dependencies?.['better-sqlite3'], knex: backendPackage.devDependencies?.knex,
    },
    protocol,
    flags: { ...RUNTIME_FLAGS, secrets: 'generated per child in memory, never recorded', identityTransport: 'x-csrm-dev-identity header (guarded idambox-keycloak development binding)' },
    quietHost: { attested: options['quiet-host'] === 'attested', samples: [await sampleHostIdle()] },
    adapter,
    conditions: {},
    synthetic: catalogue === 'base' ? null : { contentTypes: SYNTHETIC.contentTypes, functions: SYNTHETIC.functions, functionApis: SYNTHETIC.functionApis, application: SYNTHETIC.application.slug, secondRoleHolders: SYNTHETIC.secondRoleHolders },
    fixtureDigest: null, syntheticDigest: null,
    commands: [{ command, startedAt: new Date().toISOString(), finishedAt: null, exitCode: null }],
    web: { complete: false, attempts: [] },
    rawFiles: [],
  };
  const save = () => writeFile(path.join(root, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await save();
  try {
    for (const condition of catalogue === 'both' ? ['base', 'synthetic'] : [catalogue]) {
      manifest.conditions[condition] = [];
      for (let repetition = 0; repetition < protocol[mode].repetitions; repetition += 1) {
        console.log(`${id}: ${condition}, repetition ${repetition + 1} of ${protocol[mode].repetitions}`);
        const { runtime, copied } = await prepareRuntime(root, condition, repetition);
        const samplesDirectory = path.join(root, condition, `samples-${repetition}`);
        await mkdir(samplesDirectory);
        const compileFile = path.join(samplesDirectory, 'compile-result.json');
        await childRun('compile', runtime, condition, mode, compileFile, adapter?.url);
        const { compileMs } = JSON.parse(await readFile(compileFile, 'utf8'));
        const resultFile = path.join(samplesDirectory, 'child-result.json');
        await childRun('measure', runtime, condition, mode, resultFile, adapter?.url);
        const result = JSON.parse(await readFile(resultFile, 'utf8'));
        const entry = {
          repetition, runtime: relative(runtime), copied, compileMs, bootMs: result.bootMs, databaseVersion: result.databaseVersion,
          fixtureDigest: result.fixtureDigest, syntheticDigest: result.synthetic.logicalDigest, synthetic: result.synthetic,
          loaderPathLabels: result.loaderPathLabels, loaderScoped: result.loaderScoped, admission: result.admission, counter: result.counter,
          memory: { steadyRssMiB: result.memory.steadyRssMiB, peakRssMiB: result.memory.peakRssMiB, bootPeakRssMiB: result.memory.bootPeakRssMiB, intervalMs: result.memory.intervalMs, includesDescendants: false },
          build: { status: 'INCOMPLETE', reason: 'smoke mode skips the admin build' },
          raw: {},
        };
        entry.raw.loader = await writeEvidence(manifest, path.join(samplesDirectory, 'loader-samples.json'), result.loader);
        entry.raw.http = await writeEvidence(manifest, path.join(samplesDirectory, 'http-samples.json'), result.http);
        entry.raw.memory = await writeEvidence(manifest, path.join(samplesDirectory, 'memory-samples.json'), result.memory);
        entry.raw.fixtures = await writeEvidence(manifest, path.join(samplesDirectory, 'fixtures.json'), { logicalFixtures: result.logicalFixtures, resolvedIdentifiers: result.resolvedIdentifiers, synthetic: result.synthetic });
        if (protocol[mode].build) entry.build = await adminBuild(runtime);
        manifest.conditions[condition].push(entry);
        if (manifest.fixtureDigest && manifest.fixtureDigest !== result.fixtureDigest) throw new Error('Logical CSRM fixtures differ between repetitions or conditions');
        manifest.fixtureDigest = result.fixtureDigest;
        if (condition === 'synthetic') {
          if (manifest.syntheticDigest && manifest.syntheticDigest !== result.synthetic.logicalDigest) throw new Error('Synthetic fixtures differ between repetitions');
          manifest.syntheticDigest = result.synthetic.logicalDigest;
        }
        await save();
        if (entry.build.status === 'failed') throw new Error(`Admin build failed; log: ${entry.build.log}`);
      }
    }
    manifest.status = 'success';
    manifest.commands[0].exitCode = 0;
  } catch (error) {
    manifest.status = 'failed';
    manifest.commands[0].exitCode = 1;
    manifest.failure = error instanceof Error ? error.message : 'Run failed';
    throw error;
  } finally {
    manifest.quietHost.samples.push(await sampleHostIdle());
    manifest.finishedAt = new Date().toISOString();
    manifest.commands[0].finishedAt = manifest.finishedAt;
    await save();
  }
  console.log(`${id}: ${manifest.status}; evidence ${relative(root)}`);
}

async function captureWeb(options) {
  const root = runPath(options['run-id']);
  await assertInside(runsRoot, root);
  const manifestFile = path.join(root, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
  if (!/^-?\d+$/.test(options['exit-code'] ?? '')) {
    throw new Error(`--exit-code=<exit status of "${WEB_COMMAND}"> is required: the JSON record alone cannot prove the spec's own assertions passed`);
  }
  const input = await realpath(path.resolve(repositoryRoot, options.input ?? ''));
  await assertInside(path.join(repositoryRoot, 'apps', 'csrm', '.tmp', 'performance'), input);
  const text = await readFile(input, 'utf8');
  const records = JSON.parse(text);
  const expected = JSON.parse(await readFile(new URL('./web-routes.json', import.meta.url), 'utf8'));
  const revision = git('rev-parse', 'HEAD');
  const webDirty = git('status', '--porcelain', '--', 'apps/csrm', 'apps/backend/src', 'apps/backend/config').length > 0;
  const reasons = validateWebRecords(records, expected, { finishedAt: manifest.finishedAt, exitCode: Number(options['exit-code']) });
  if (manifest.status !== 'success') reasons.push('Benchmark run did not succeed');
  if (revision !== manifest.revision) reasons.push(`Revision ${revision} differs from the benchmark revision ${manifest.revision}`);
  if (webDirty) reasons.push('Application code had uncommitted changes when the web record was captured');
  await mkdir(path.join(root, 'web'), { recursive: true });
  const attempt = manifest.web.attempts.length + 1;
  const copy = path.join(root, 'web', `attempt-${attempt}-baseline-desktop.json`);
  await writeFile(copy, text, { flag: 'wx' });
  const record = {
    attempt, capturedAt: new Date().toISOString(), complete: reasons.length === 0, reasons, outsideFrozenSet: webRecordsOutsideFrozenSet(records, expected), command: WEB_COMMAND, exitCode: Number(options['exit-code']),
    revision, source: relative(input), copy: relative(copy), sha256: digest(text),
    specDigest: digest(await readFile(path.join(repositoryRoot, 'apps', 'csrm', 'e2e', 'performance.spec.ts'))),
    configDigest: digest(await readFile(path.join(repositoryRoot, 'apps', 'csrm', 'playwright.config.ts'))),
    captureCommand: ['node apps/backend/scripts/lms-benchmark/cli.mjs', ...process.argv.slice(2)].join(' '),
  };
  manifest.web.attempts.push(record);
  manifest.web.complete = record.complete;
  manifest.web.latest = attempt;
  await writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  if (!record.complete) {
    console.error(`Web evidence recorded as INCOMPLETE (attempt ${attempt}):\n- ${reasons.join('\n- ')}`);
    process.exitCode = 1;
  } else console.log(`Web evidence complete (attempt ${attempt}); copy ${record.copy}`);
  if (record.outsideFrozenSet.length) console.log(`Measured, outside the frozen set (not judged):\n- ${record.outsideFrozenSet.join('\n- ')}`);
}

export const HELP = `LMS go/no-go benchmark (disposable; never grants approval)

run --stage=before|after --catalogue=base|synthetic|both --mode=smoke|full --run-id=ID [--quiet-host=attested] [--adapter=PATH.mjs]
    smoke: 1 fresh boot per condition, no admin build, 2 warm-ups, 5 samples per series (correctness only, never evidence)
    full:  5 fresh boot/build repetitions per condition, 20 warm-ups, 200 samples; requires --quiet-host=attested
    Existing run ids are refused. Evidence: apps/backend/.tmp/lms-benchmark/ID/
capture-web --run-id=ID --input=apps/csrm/.tmp/performance/baseline-desktop.json --exit-code=N
    Copies the unchanged web spec record into the run; N is the spec command's exit status. Incomplete unless N=0,
    the record is fresh, all ten route/actor pairs pass their unchanged budgets and the revision matches.
report --before=ID [--after=ID] --output=${REPORT_PATH}
    Appends an evidence snapshot. Preserves any existing text and operator decision; never writes GO.
`;

export function parseOptions(flags) {
  const options = {};
  for (const flag of flags) {
    const match = /^--([a-z-]+)=(.*)$/.exec(flag);
    if (!match || match[2] === '' || Object.hasOwn(options, match[1])) throw new Error(`Use unique --name=value options (got ${JSON.stringify(flag)})`);
    options[match[1]] = match[2];
  }
  return options;
}

export async function main(args) {
  if (args.length === 0 || args.includes('--help') || args[0] === 'help') { console.log(HELP); return; }
  const [command, ...flags] = args;
  const options = parseOptions(flags);
  const allowed = { run: ['stage', 'catalogue', 'mode', 'run-id', 'quiet-host', 'adapter'], report: ['before', 'after', 'output'], 'capture-web': ['run-id', 'input', 'exit-code'] };
  if (!allowed[command]) throw new Error(`Unknown command ${command}; see --help`);
  const unknown = Object.keys(options).filter((key) => !allowed[command].includes(key));
  if (unknown.length) throw new Error(`Unknown option(s) for ${command}: ${unknown.join(', ')}`);
  if (command === 'run') return run(options);
  if (command === 'capture-web') return captureWeb(options);
  if (!options.before) throw new Error('report requires --before=ID');
  const output = path.resolve(repositoryRoot, options.output ?? REPORT_PATH);
  if (output !== path.resolve(repositoryRoot, REPORT_PATH)) throw new Error(`Report output must be ${REPORT_PATH}`);
  const { appended } = await generateReport({ before: options.before, after: options.after, output });
  console.log(appended ? `Report snapshot appended to ${REPORT_PATH}; existing text and decision preserved.` : `Report already holds this snapshot; ${REPORT_PATH} unchanged.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
