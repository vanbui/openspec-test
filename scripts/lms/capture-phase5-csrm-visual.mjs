import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { cpus, release, totalmem } from 'node:os';
import { canonical, cellsFor, comparePng, decodePng, liveInputs, loadManifest, sha256, treeDigest } from './verify-visual-evidence.mjs';

export const repository = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const evidencePath = '.planning/tmp/lms-phase5-csrm-visual';
const fixture = 'packages/design-tokens/fixtures/theme.spec.ts';
const permittedAfter = new Set(['packages/design-tokens/edbright.css', fixture]);
const check = (condition, message) => { if (!condition) throw new Error(message); };
const git = (root, args) => execFileSync('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024 });
export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
export function saveJson(path, value) { writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx', mode: 0o600 }); }

/** Check every existing component, including dangling links, before creating anything. */
export function contained(root, candidate) {
  root = resolve(root);
  const target = resolve(root, candidate);
  const rel = relative(root, target);
  check(rel !== '' && !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`), 'Output path outside repository');
  check(realpathSync(root) === root, 'Repository path through a symlink');
  let cursor = root;
  for (const part of rel.split(sep)) {
    cursor = join(cursor, part);
    let stat;
    try { stat = lstatSync(cursor); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    check(!stat.isSymbolicLink(), `Path through a symlink: ${cursor}`);
    check(realpathSync(cursor) === cursor, `Path through a symlink: ${cursor}`);
  }
  return target;
}
export function ignoredDirectory(root, path) {
  const target = contained(root, path);
  git(root, ['check-ignore', '--', relative(root, target)]);
  return target;
}
export function tokenInputs(root) {
  const paths = readdirSync(join(root, 'packages/design-tokens')).filter((name) => name.endsWith('.css')).map((name) => `packages/design-tokens/${name}`);
  check(paths.length > 0, 'Missing token CSS inputs');
  return Object.fromEntries([...paths, fixture].sort().map((path) => [path, sha256(readFileSync(contained(root, path)))]));
}
export function assertHeadTokens(root, tokens) {
  const tracked = git(root, ['ls-tree', '-r', '--name-only', 'HEAD', '--', 'packages/design-tokens']).toString().trim().split('\n')
    .filter((path) => /^packages\/design-tokens\/[^/]+\.css$/.test(path) || path === fixture).sort();
  check(canonical(tracked) === canonical(Object.keys(tokens).sort()), 'Token input set differs from HEAD');
  for (const [path, digest] of Object.entries(tokens)) check(sha256(git(root, ['show', `HEAD:${path}`])) === digest, `Token hash differs from HEAD: ${path}`);
}
export function assertSame(expected, actual, label) { check(canonical(expected) === canonical(actual), `${label} changed`); }
export function captureContract(root, manifest = loadManifest(root)) {
  const paths = git(root, ['ls-files', '-c', '-o', '--exclude-standard', '-z', '--', 'apps/backend/src', 'apps/csrm', 'packages', 'pnpm-lock.yaml', 'package.json']).toString().split('\0')
    .filter((path) => path && !path.split('/').some((part) => part.startsWith('.env'))
      && !/\.(?:md|test\.[^/]+|spec\.[^/]+)$/.test(path));
  const sources = Object.fromEntries(paths.map((path) => [path, sha256(readFileSync(contained(root, path)))]));
  const inputs = { ...sources, ...liveInputs(root, manifest) };
  for (const [path, digest] of Object.entries(inputs)) check(digest !== null, `Missing input/font/asset: ${path}`);
  return { manifest, seed: { clock: manifest.environment.fixedBrowserTime, mechanism: 'async-context seed function clock, including persistence timestamps' },
    browser: manifest.browser, platform: { os: process.platform, architecture: process.arch, release: release() },
    inputs: { ...inputs, ...tokenInputs(root),
      'apps/lms/e2e/csrm-token-regression.spec.ts': sha256(readFileSync(join(root, 'apps/lms/e2e/csrm-token-regression.spec.ts'))),
      'scripts/lms/capture-phase5-csrm-visual.mjs': sha256(readFileSync(fileURLToPath(import.meta.url))),
      'apps/csrm/e2e/global-setup.ts': sha256(readFileSync(join(root, 'apps/csrm/e2e/global-setup.ts'))) }, tokens: tokenInputs(root) };
}
export function assertContract(before, after, mode) {
  for (const field of ['manifest', 'seed', 'browser', 'platform']) assertSame(before[field], after[field], field);
  for (const group of ['inputs', 'tokens']) {
    assertSame(Object.keys(before[group]).sort(), Object.keys(after[group]).sort(), `${group} paths`);
    for (const path of Object.keys(before[group])) {
      if (mode === 'after' && permittedAfter.has(path)) continue;
      assertSame(before[group][path], after[group][path], `token/input hash ${path}`);
    }
  }
}

/** Re-read bytes rather than trusting producer flags or comparison reports. */
export function verifyMatrix(root, directory, contract, records, baseline, onComparison = () => {}) {
  const cells = cellsFor(contract.manifest);
  check(records.length === cells.length, 'Missing cell or duplicate cell');
  const seen = new Set();
  return cells.map((cell) => {
    const record = records.find((entry) => entry.id === cell.id);
    check(record && !seen.has(record.id), `Missing cell: ${cell.id}`); seen.add(record.id);
    assertSame(record.cell, cell, 'Cell route/viewport');
    const state = contract.manifest.states.find((entry) => entry.id === cell.state);
    check(record.actor === state.actor && record.sourceRoute === state.route, 'Actor or route changed');
    check(record.browserVersion === contract.browser.version && record.seedClock === contract.seed.clock, 'Browser version or clock changed');
    const route = record.route;
    check(typeof route === 'string' && (state.action ? new RegExp(contract.manifest.fixtures.detailPathPattern).test(route) : route === state.route), 'Resolved route changed');
    check(record.captures?.length === 2, 'Require two independent captures');
    const bytes = record.captures.map((capture, index) => {
      check(capture.image === `${cell.id}-${index + 1}.png`, 'Invalid capture image path');
      const png = readFileSync(contained(root, join(directory, capture.image)));
      check(png.length && sha256(png) === capture.sha256, 'Capture hash mismatch');
      const decoded = decodePng(png);
      check(decoded.width === cell.viewport.width && decoded.height === cell.viewport.height, 'Capture viewport mismatch');
      check(capture.fonts?.length > 0 && capture.fonts.every((font) => font.status === 'loaded') && capture.assetsReady === true && capture.stable === true && capture.networkErrors?.length === 0, 'Missing fonts/assets or unexpected network');
      check(capture.render === index + 1 && capture.context !== record.captures[1 - index].context, 'Captures must use independent contexts');
      return png;
    });
    check(bytes[0].equals(bytes[1]), `Nondeterministic second capture: ${cell.id}`);
    let comparison = { equal: true, differingPixels: 0, dimensionsMatch: true };
    if (baseline) {
      const old = readFileSync(contained(root, join(baseline, `${cell.id}-1.png`)));
      comparison = comparePng(old, bytes[0]);
      onComparison({ id: cell.id, bytesEqual: old.equals(bytes[0]), comparison });
      check(old.equals(bytes[0]), `Unexplained after diff: ${cell.id}`);
    }
    return { id: cell.id, independentBytesEqual: true, comparison };
  });
}

// Loaded before the unchanged harness and all its Node children. The seed clock
// propagates through asynchronous persistence, while attestation/auth clocks stay real.
export function preloadSource() {
  return `const { AsyncLocalStorage } = require('node:async_hooks');
const { appendFileSync } = require('node:fs');
const Module = require('node:module');
const net = require('node:net');
const dns = require('node:dns');
const local = h => ['localhost', '127.0.0.1', '::1', '[::1]'].includes(h);
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function(...args) {
  const normalized = Array.isArray(args[0]) ? args[0] : args;
  const a = normalized[0]; const options = typeof a === 'object' ? a : { port: a, host: typeof normalized[1] === 'string' ? normalized[1] : 'localhost' };
  if (options.path || !local(options.host || 'localhost')) throw new Error('NONLOCAL_NETWORK_REFUSED');
  return connect.apply(this, args);
};
const lookup = dns.lookup;
dns.lookup = function(host, ...args) { if (!local(host)) throw new Error('NONLOCAL_DNS_REFUSED'); return lookup.call(this, host, ...args); };
const context = new AsyncLocalStorage(); const NativeDate = Date;
// Bound once: code that saves and restores Date.now writes this hook onto the real Date, so it must never read Date.now.
const nativeNow = NativeDate.now.bind(NativeDate);
const fixed = Date.parse(process.env.P5_SEED_CLOCK);
if (!Number.isFinite(fixed)) throw new Error('INVALID_SEED_CLOCK');
const tick = () => { const store = context.getStore(); if (store) store.dateReads++; return store ? fixed : nativeNow(); };
global.Date = new Proxy(NativeDate, {
  construct(target, args, ctor) { return Reflect.construct(target, args.length ? args : [tick()], ctor); },
  apply() { return new NativeDate(tick()).toString(); },
  get(target, key) { return key === 'now' ? tick : Reflect.get(target, key); },
});
const load = Module._load; const wrapped = new WeakSet();
Module._load = function(request, parent, ...rest) {
  const exports = load.call(this, request, parent, ...rest);
  const path = Module._resolveFilename(request, parent);
  if (process.env.P5_SEED_PROOF && /[\\\\/]bootstrap[\\\\/]seed-[^/\\\\]+\\.[cm]?js$/.test(path) && exports && !wrapped.has(exports)) {
    wrapped.add(exports);
    for (const key of Object.keys(exports)) if (typeof exports[key] === 'function' && /^seed/.test(key)) {
      const original = exports[key];
      exports[key] = function(...args) {
        const store = { dateReads: 0 };
        const finish = value => { appendFileSync(process.env.P5_SEED_PROOF, JSON.stringify({ function: key, path, clock: new NativeDate(fixed).toISOString(), dateReads: store.dateReads, completed: true }) + '\\n', { mode: 0o600 }); return value; };
        return context.run(store, () => { const result = original.apply(this, args); return result && typeof result.then === 'function' ? result.then(finish) : finish(result); });
      };
    }
  }
  return exports;
};\n`;
}

/**
 * Playwright compiles the generated config and the browser spec to CommonJS, and that loader cannot import this ES
 * module. Both load this CommonJS guard instead, written from the runner's own definitions so the checks cannot drift.
 */
export function guardSource() {
  return `'use strict';
const { execFileSync } = require('node:child_process');
const { lstatSync, readFileSync, realpathSync } = require('node:fs');
const { isAbsolute, join, relative, resolve, sep } = require('node:path');
const { createHash } = require('node:crypto');
const sha256 = ${sha256.toString()};
const canonical = ${canonical.toString()};
const check = ${check.toString()};
const git = ${git.toString()};
const readJson = ${readJson.toString()};
${contained.toString()}
${ignoredDirectory.toString()}
${assertSame.toString()}
module.exports = { sha256, canonical, contained, ignoredDirectory, readJson, assertSame };
`;
}

export function configurationSource(root, directory) {
  const literal = JSON.stringify;
  return `import base from ${literal(join(root, 'apps/csrm/playwright.config.ts'))};
import { defineConfig } from ${literal(join(root, 'apps/csrm/node_modules/@playwright/test/index.mjs'))};
import { ignoredDirectory } from ${literal(join(directory, 'guard.cjs'))};
import { resolve } from 'node:path';
const root = ${literal(root)};
const servers = Array.isArray(base.webServer) ? base.webServer : [base.webServer];
for (const path of [process.env.TMPDIR, process.env.TMP, process.env.TEMP,
  process.env.CSRM_E2E_NEXT_DIST_DIR && resolve(root, 'apps/csrm', process.env.CSRM_E2E_NEXT_DIST_DIR),
  ...servers.flatMap(server => [server.env?.DATABASE_FILENAME && resolve(root, 'apps/backend', server.env.DATABASE_FILENAME),
    server.env?.IDAMBOX_PRIVATE_LOCAL_DIR, server.env?.CSRM_E2E_RUNTIME_ROOT, server.env?.CSRM_E2E_RUNTIME_ATTESTATION_PATH])].filter(Boolean)) ignoredDirectory(root, path);
export default defineConfig({ ...base,
  testDir: resolve(root, 'apps/lms/e2e'), testMatch: 'csrm-token-regression.spec.ts', testIgnore: [],
  globalSetup: ${literal(join(directory, 'setup.ts'))},
  workers: 1, retries: 0, fullyParallel: false, reporter: [['list']],
  outputDir: ${literal(join(directory, 'test-results'))},
  // One software raster thread, no partial raster and a fixed sRGB profile: multi-threaded raster can blur a soft
  // shadow differently by one level between renders. Before and after both use these flags.
  projects: [{ name: 'desktop', use: { ...base.projects[0].use, headless: true, launchOptions: { args: [
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
    '--disable-gpu', '--disable-gpu-rasterization', '--disable-partial-raster', '--num-raster-threads=1', '--force-color-profile=srgb',
  ] } } }],
  webServer: servers.map((server, index) => ({ ...server,
    cwd: resolve(root, index === 0 ? 'apps/backend' : 'apps/csrm'),
    env: { ...server.env, TMPDIR: process.env.TMPDIR, TMP: process.env.TMP, TEMP: process.env.TEMP,
      NODE_OPTIONS: process.env.NODE_OPTIONS, pnpm_config_verify_deps_before_run: 'false',
      P5_SEED_CLOCK: process.env.P5_SEED_CLOCK,
      ...(index === 0 ? { P5_SEED_PROOF: ${literal(join(directory, 'seed.jsonl'))} } : {}) },
    reuseExistingServer: false,
  })),
});\n`;
}

/** Apply the same local-only policy to the existing harness warm-up browser. */
export function setupSource(root) {
  return `import { chromium } from ${JSON.stringify(join(root, 'apps/csrm/node_modules/@playwright/test/index.mjs'))};
import warmUp from ${JSON.stringify(join(root, 'apps/csrm/e2e/global-setup.ts'))};
export default async function setup() {
  const launch = chromium.launch.bind(chromium);
  const errors: string[] = [];
  chromium.launch = async (options) => {
    const browser = await launch({ ...options, args: [...(options?.args ?? []), '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (settings) => {
      const context = await newContext({ ...settings, serviceWorkers: 'block' });
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
          errors.push('NONLOCAL_WARM_UP_REQUEST'); await route.abort();
        } else await route.continue();
      });
      return context;
    };
    return browser;
  };
  try { await warmUp(); if (errors.length) throw new Error(errors.join(',')); }
  finally { chromium.launch = launch; }
}\n`;
}

export function browserMetadata(root, manifest) {
  const require = createRequire(join(root, 'apps/csrm/package.json'));
  const testRequire = createRequire(require.resolve('@playwright/test/package.json'));
  const runtimeRequire = createRequire(testRequire.resolve('playwright/package.json'));
  const core = dirname(runtimeRequire.resolve('playwright-core/package.json'));
  const installed = readJson(join(core, 'browsers.json')).browsers.find((entry) => entry.name === 'chromium');
  check(require('@playwright/test/package.json').version === manifest.browser.playwrightVersion, 'Playwright version changed');
  check(installed?.browserVersion === manifest.browser.version && installed.revision === manifest.browser.revision, 'Installed browser version/revision changed');
  const { registry } = runtimeRequire(join(core, 'lib/server/registry/index.js'));
  const executables = ['chromium', 'chromium-headless-shell'].map((name) => ({ name, path: registry.findExecutable(name).executablePath() }));
  return { playwrightVersion: manifest.browser.playwrightVersion, revision: installed.revision, version: installed.browserVersion, executables };
}
export function browserInstallation(root, manifest) {
  const metadata = browserMetadata(root, manifest);
  return { ...metadata, executables: metadata.executables.map((entry) => {
    check(entry.path && existsSync(entry.path), 'Installed browser missing; downloads forbidden');
    return { ...entry, sha256: sha256(readFileSync(entry.path)) };
  }) };
}

export function main(args = process.argv.slice(2)) {
  check(args.length === 1 && ['--before', '--after'].includes(args[0]), 'Use exactly --before or --after');
  const mode = args[0].slice(2);
  const root = repository;
  const processTemp = contained(root, join(evidencePath, 'process-tmp'));
  for (const name of ['TMPDIR', 'TMP', 'TEMP']) process.env[name] = processTemp;
  process.env.pnpm_config_verify_deps_before_run = 'false';
  const evidence = ignoredDirectory(root, evidencePath);
  ignoredDirectory(root, processTemp);
  mkdirSync(processTemp, { recursive: true, mode: 0o700 });
  const directory = ignoredDirectory(root, join(evidence, mode));
  check(!existsSync(directory), `Refusing to overwrite ${mode} evidence (including failed runs)`);
  const current = captureContract(root);
  const installation = browserInstallation(root, current.manifest);
  let before;
  let beforeManifestHash;
  const baseline = contained(root, join(evidence, 'before'));
  if (mode === 'before') assertHeadTokens(root, current.tokens);
  else {
    before = readJson(contained(root, join(baseline, 'run.json')));
    beforeManifestHash = sha256(readFileSync(join(baseline, 'run.json')));
    assertSame(before.status, 'frozen', 'Before status');
    assertSame(before.mode, 'before', 'Before mode');
    verifyMatrix(root, baseline, before.contract, before.cells);
    assertContract(before.contract, current, 'after');
    assertSame(before.provenance.installation, installation, 'Browser installation');
  }
  for (const path of ['apps/backend/.tmp', 'apps/backend/dist', 'apps/backend/.strapi', 'apps/backend/build', 'apps/csrm/.tmp']) ignoredDirectory(root, path);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const temp = ignoredDirectory(root, join(directory, 'tmp'));
  mkdirSync(temp, { mode: 0o700 });
  for (const name of ['TMPDIR', 'TMP', 'TEMP']) process.env[name] = temp;
  const command = ['pnpm', '--dir', 'apps/csrm', 'exec', 'playwright', 'test', '--config', join(directory, 'capture.config.ts'), '--project=desktop', '--workers=1', '--retries=0'];
  const provenance = { node: process.version, pnpm: execFileSync('pnpm', ['--version'], { encoding: 'utf8' }).trim(), workers: 1,
    host: { platform: process.platform, architecture: process.arch, release: release(), cpu: cpus()[0]?.model, logicalCpus: cpus().length, memoryBytes: totalmem() },
    temporaryRoot: temp, sleepPrevention: process.platform === 'darwin' ? '/usr/bin/caffeinate -i' : null,
    revision: git(root, ['rev-parse', 'HEAD']).toString().trim(), gitTree: git(root, ['rev-parse', 'HEAD^{tree}']).toString().trim(), workingTreeDigest: treeDigest(root),
    command, installation, invocation: `node scripts/lms/capture-phase5-csrm-visual.mjs --${mode}`, seedClock: current.seed.clock };
  saveJson(join(directory, 'contract.json'), current);
  saveJson(join(directory, 'provenance.json'), provenance);
  writeFileSync(join(directory, 'preload.cjs'), preloadSource(), { flag: 'wx', mode: 0o600 });
  writeFileSync(join(directory, 'guard.cjs'), guardSource(), { flag: 'wx', mode: 0o600 });
  writeFileSync(join(directory, 'capture.config.ts'), configurationSource(root, directory), { flag: 'wx', mode: 0o600 });
  writeFileSync(join(directory, 'setup.ts'), setupSource(root), { flag: 'wx', mode: 0o600 });
  const env = { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp, pnpm_config_verify_deps_before_run: 'false',
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1', NEXT_TELEMETRY_DISABLED: '1', STRAPI_TELEMETRY_DISABLED: 'true',
    NODE_OPTIONS: `--require=${JSON.stringify(join(directory, 'preload.cjs'))}`, P5_SEED_CLOCK: current.seed.clock, P5_VISUAL_DIRECTORY: directory };
  // caffeinate holds the host awake for the complete harness, without a background daemon.
  const executable = process.platform === 'darwin' ? '/usr/bin/caffeinate' : command[0];
  const childArgs = process.platform === 'darwin' ? ['-i', ...command] : command.slice(1);
  const result = spawnSync(executable, childArgs, { cwd: root, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  writeFileSync(join(directory, 'capture.log'), `${result.stdout ?? ''}\n${result.stderr ?? ''}`, { flag: 'wx', mode: 0o600 });
  assertContract(current, captureContract(root), 'before');
  assertSame(provenance.workingTreeDigest, treeDigest(root), 'Working tree during capture');
  assertSame(installation, browserInstallation(root, current.manifest), 'Browser installation during capture');
  if (mode === 'before') assertHeadTokens(root, current.tokens);
  check(!result.error && result.status === 0, `Capture failed: ${result.error?.message ?? result.status}; see ${directory}/capture.log`);
  const seed = readFileSync(contained(root, join(directory, 'seed.jsonl')), 'utf8').trim().split('\n').map(JSON.parse);
  check(seed.some((entry) => entry.function === 'seedQuestionnaireWorkflow' && entry.completed && entry.dateReads > 0)
    && seed.every((entry) => entry.clock === current.seed.clock), 'Missing pinned seed creation proof');
  const cells = readJson(contained(root, join(directory, 'cells.json')));
  const comparisons = verifyMatrix(root, directory, current, cells, mode === 'after' ? baseline : undefined,
    (comparison) => saveJson(join(directory, `${comparison.id}.comparison.json`), comparison));
  if (before) assertSame(beforeManifestHash, sha256(readFileSync(contained(root, join(baseline, 'run.json')))), 'Frozen before manifest during capture');
  saveJson(join(directory, 'comparisons.json'), comparisons);
  saveJson(join(directory, 'run.json'), { status: 'frozen', mode, contract: current, provenance, seed, cells,
    beforeManifestHash: beforeManifestHash ?? null });
  process.stdout.write(`${mode} matrix frozen: ${directory}/run.json\n`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); } catch (error) { process.stderr.write(`${error.message}\n`); process.exitCode = 1; }
}
