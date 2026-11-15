import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { runInNewContext } from 'node:vm';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import { assertContract, assertHeadTokens, browserMetadata, captureContract, configurationSource, contained, evidencePath, guardSource, ignoredDirectory, preloadSource, repository, setupSource, tokenInputs, verifyMatrix } from './capture-phase5-csrm-visual.mjs';
import { canonical, cellsFor, comparePng, loadManifest, sha256 } from './verify-visual-evidence.mjs';

const temporary = ignoredDirectory(repository, `${evidencePath}/unit`);
mkdirSync(temporary, { recursive: true });
const scratch = mkdtempSync(join(temporary, 'case-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const manifest = loadManifest(repository);
const digest = sha256('original');
const frozen = { manifest, seed: { clock: manifest.environment.fixedBrowserTime }, browser: manifest.browser,
  platform: { os: 'darwin', architecture: 'x64' }, inputs: { 'packages/design-tokens/edbright.css': digest, 'packages/design-tokens/bproton.css': digest, 'packages/design-tokens/fixtures/theme.spec.ts': digest },
  tokens: { 'packages/design-tokens/edbright.css': digest, 'packages/design-tokens/bproton.css': digest, 'packages/design-tokens/fixtures/theme.spec.ts': digest } };
const crc32 = (data) => {
  let crc = 0xffffffff;
  for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
};
function chunk(type, bytes) {
  const label = Buffer.from(type); const length = Buffer.alloc(4); length.writeUInt32BE(bytes.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([label, bytes])));
  return Buffer.concat([length, label, bytes, crc]);
}
function png({ width, height }, shade = 0, compression = 6) {
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height, shade);
  for (let y = 0; y < height; y++) raw[y * (width * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: compression })), chunk('IEND', Buffer.alloc(0))]);
}
const images = new Map(manifest.viewports.map((viewport) => [viewport.width, png(viewport)]));
let sequence = 0;
function fixture() {
  const directory = join(scratch, `matrix-${sequence++}`); mkdirSync(directory);
  const contract = structuredClone(frozen);
  const records = cellsFor(contract.manifest).map((cell) => {
    const state = contract.manifest.states.find((state) => state.id === cell.state);
    const captures = [1, 2].map((render) => {
      const image = `${cell.id}-${render}.png`; const bytes = images.get(cell.viewport.width);
      writeFileSync(join(directory, image), bytes);
      return { image, sha256: sha256(bytes), render, context: `independent-${render}`,
        fonts: [{ family: 'local-font', status: 'loaded' }], assetsReady: true, stable: true, networkErrors: [] };
    });
    return { id: cell.id, cell, actor: state.actor, sourceRoute: state.route,
      route: state.action ? '/app/review/questionnaires/seeded-document' : state.route,
      browserVersion: contract.browser.version, seedClock: contract.seed.clock, captures };
  });
  return { directory, contract, records };
}
function verify(f, baseline) { return verifyMatrix(repository, f.directory, f.contract, f.records, baseline); }
function replaceCapture(f, index, bytes) {
  const capture = f.records[0].captures[index]; writeFileSync(join(f.directory, capture.image), bytes); capture.sha256 = sha256(bytes);
}

test('actual manifest supplies all 36 unchanged actor/route/viewport/preference cells', () => {
  assert.equal(cellsFor(manifest).length, 36);
  assert.deepEqual(manifest.viewports, [{ width: 375, height: 812 }, { width: 1440, height: 900 }]);
  const contract = captureContract(repository);
  assert.equal(contract.manifest.manifestDigest, manifest.manifestDigest);
  assertHeadTokens(repository, tokenInputs(repository));
  assert.equal(Object.keys(contract.tokens).filter((path) => path.endsWith('.css')).length > 0, true);
});

test('installed package metadata pins both browser executable paths without launching them', () => {
  const metadata = browserMetadata(repository, manifest);
  assert.equal(metadata.version, manifest.browser.version);
  assert.equal(metadata.revision, manifest.browser.revision);
  assert.deepEqual(metadata.executables.map((entry) => entry.name), ['chromium', 'chromium-headless-shell']);
  const changed = structuredClone(manifest); changed.browser.version = '0.0.0';
  assert.throws(() => browserMetadata(repository, changed), /browser version/);
});

test('browser spec passes strict TypeScript checking without executing it', () => {
  const require = createRequire(join(repository, 'apps/lms/package.json'));
  const ts = require('typescript');
  const program = ts.createProgram([join(repository, 'apps/lms/e2e/csrm-token-regression.spec.ts')], {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true, noEmit: true, skipLibCheck: true, resolveJsonModule: true, esModuleInterop: true,
    typeRoots: [join(repository, 'apps/lms/node_modules/@types')], types: ['node'],
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => repository, getCanonicalFileName: (path) => path, getNewLine: () => '\n',
  }));
});

test('complete double-captured matrix and exact after comparison pass', () => {
  const before = fixture(); const after = fixture();
  assert.equal(verify(before).length, 36);
  assert.equal(verify(after, before.directory).every((cell) => cell.comparison.equal), true);
});

for (const [name, change, expected] of [
  ['seed clock', (c) => { c.seed.clock = '2026-10-24T00:00:00.000Z'; }, /seed changed/],
  ['route', (c) => { c.manifest.states[0].route = '/app/other'; }, /manifest changed/],
  ['browser version', (c) => { c.browser = { ...c.browser, version: '0.0.0' }; }, /browser changed/],
  ['token hash', (c) => { c.tokens['packages/design-tokens/edbright.css'] = sha256('changed'); }, /hash.*changed/],
]) test(`refuse changed ${name}`, () => {
  const candidate = structuredClone(frozen); change(candidate);
  assert.throws(() => assertContract(frozen, candidate, 'before'), expected);
});

test('after permits only the two authorized token inputs; other inputs and routes remain frozen', () => {
  const changed = structuredClone(frozen);
  for (const group of ['tokens', 'inputs']) {
    changed[group]['packages/design-tokens/edbright.css'] = sha256('approved-change');
    changed[group]['packages/design-tokens/fixtures/theme.spec.ts'] = sha256('fixture-change');
  }
  assert.doesNotThrow(() => assertContract(frozen, changed, 'after'));
  changed.inputs['packages/design-tokens/bproton.css'] = sha256('unapproved-change');
  assert.throws(() => assertContract(frozen, changed, 'after'), /hash.*changed/);
  const route = structuredClone(frozen); route.manifest.states[0].route = '/app/changed';
  assert.throws(() => assertContract(frozen, route, 'after'), /manifest changed/);
});

test('HEAD token assertion rejects changed hashes and untracked token additions', () => {
  const tokens = tokenInputs(repository);
  const changed = { ...tokens, 'packages/design-tokens/edbright.css': sha256('changed') };
  assert.throws(() => assertHeadTokens(repository, changed), /Token hash differs from HEAD/);
  assert.throws(() => assertHeadTokens(repository, { ...tokens, 'packages/design-tokens/untracked.css': digest }), /input set differs/);
});

for (const [name, change, expected] of [
  ['single capture', (f) => f.records[0].captures.pop(), /two independent/],
  ['same context', (f) => { f.records[0].captures[1].context = f.records[0].captures[0].context; }, /independent contexts/],
  ['missing cell', (f) => f.records.pop(), /Missing cell/],
  ['duplicate cell', (f) => { f.records[1] = f.records[0]; }, /Missing cell/],
  ['changed capture clock', (f) => { f.records[0].seedClock = 'wrong'; }, /clock changed/],
  ['changed capture browser', (f) => { f.records[0].browserVersion = 'wrong'; }, /Browser version/],
  ['changed captured route', (f) => { f.records[0].route = '/app/elsewhere'; }, /Resolved route changed/],
  ['missing fonts', (f) => { f.records[0].captures[0].fonts = []; }, /Missing fonts/],
  ['failed font', (f) => { f.records[0].captures[0].fonts[0].status = 'error'; }, /Missing fonts/],
  ['missing asset', (f) => { f.records[0].captures[0].assetsReady = false; }, /Missing fonts\/assets/],
  ['unexpected network', (f) => f.records[0].captures[0].networkErrors.push('external request'), /unexpected network/],
]) test(`refuse ${name}`, () => { const f = fixture(); change(f); assert.throws(() => verify(f), expected); });

test('refuse different second capture even with an accurate updated hash', () => {
  const f = fixture(); replaceCapture(f, 1, png(f.records[0].cell.viewport, 1));
  assert.throws(() => verify(f), /Nondeterministic second capture/);
});

test('byte determinism rejects different compression even when all pixels match', () => {
  const f = fixture(); const bytes = png(f.records[0].cell.viewport, 0, 9);
  assert.equal(comparePng(images.get(f.records[0].cell.viewport.width), bytes).equal, true);
  replaceCapture(f, 1, bytes); assert.throws(() => verify(f), /Nondeterministic/);
});

test('after refuses unexplained diff and retains a truthful comparison', () => {
  const before = fixture(); const after = fixture(); const differences = [];
  for (const index of [0, 1]) replaceCapture(after, index, png(after.records[0].cell.viewport, 1));
  assert.throws(() => verifyMatrix(repository, after.directory, after.contract, after.records, before.directory,
    (entry) => differences.push(entry)), /Unexplained after diff/);
  assert.equal(differences[0].bytesEqual, false);
  assert.equal(differences[0].comparison.equal, false);
});

test('outside-repository output and symlink traversal, including dangling links, are refused', () => {
  assert.throws(() => contained(repository, '../outside'), /outside repository/);
  for (const [name, target] of [['link', scratch], ['dangling', join(scratch, 'absent')]]) {
    const path = join(scratch, name); symlinkSync(target, path);
    assert.throws(() => contained(repository, join(path, 'output')), /symlink/);
  }
  assert.throws(() => ignoredDirectory(repository, 'scripts/lms/unignored-output'), /Command failed/);
});

test('runtime adapter reuses CSRM setup and config, inherits local temp and single-worker isolation', () => {
  const directory = join(scratch, 'generated');
  const config = configurationSource(repository, directory);
  assert.match(config, /apps\/csrm\/playwright.config.ts/);
  assert.match(config, /workers: 1, retries: 0/);
  assert.match(config, /TMPDIR: process.env.TMPDIR, TMP: process.env.TMP, TEMP: process.env.TEMP/);
  assert.match(config, /P5_SEED_PROOF/);
  assert.match(config, /ignoredDirectory\(root, path\)/);
  assert.match(config, /generated\/guard\.cjs/);
  for (const flag of ['--num-raster-threads=1', '--disable-partial-raster', '--force-color-profile=srgb']) assert.ok(config.includes(flag), flag);
  assert.doesNotMatch(config, /capture-phase5-csrm-visual\.mjs/);
  assert.match(setupSource(repository), /apps\/csrm\/e2e\/global-setup.ts/);
  assert.match(setupSource(repository), /NONLOCAL_WARM_UP_REQUEST/);
});

test('seed preload fixes asynchronous persistence clocks and blocks external sockets without opening a socket', async () => {
  const proof = []; let connections = 0;
  const net = { Socket: function Socket() {} };
  net.Socket.prototype.connect = () => { connections++; };
  const dns = { lookup: () => 'local' };
  const module = { _load: () => ({ seedSample: undefined }), _resolveFilename: () => '/repo/bootstrap/seed-sample.js' };
  const sandbox = { process: { env: { P5_SEED_CLOCK: manifest.environment.fixedBrowserTime, P5_SEED_PROOF: 'memory' } },
    require: (name) => ({ 'node:async_hooks': { AsyncLocalStorage }, 'node:fs': { appendFileSync: (_, value) => proof.push(JSON.parse(value)) },
      'node:module': module, 'node:net': net, 'node:dns': dns })[name] };
  sandbox.global = sandbox;
  const code = `${preloadSource()}
    const seed = { async seedSample() { const first = new Date().toISOString(); await Promise.resolve(); return [first, new Date(Date.now()).toISOString()]; } };
    // Supply a synthetic module through the loader captured by the preload.
    global.sample = seed;
    // A library that saves and restores Date.now writes the hook onto the real Date; reading the clock must still end.
    const saved = Date.now; Date.now = saved;
    global.restoredNow = Date.now();
  `;
  // The loader stub returns the seeded export created in the same VM Date realm.
  module._load = () => sandbox.sample;
  runInNewContext(code, sandbox);
  assert.equal(typeof sandbox.restoredNow, 'number');
  assert.notEqual(sandbox.restoredNow, Date.parse(manifest.environment.fixedBrowserTime));
  const wrapped = module._load('seed');
  const result = await wrapped.seedSample();
  assert.deepEqual(Array.from(result), [manifest.environment.fixedBrowserTime, manifest.environment.fixedBrowserTime]);
  assert.equal(proof[0].completed, true); assert.equal(proof[0].dateReads, 2);
  assert.throws(() => net.Socket.prototype.connect({ host: '203.0.113.1', port: 443 }), /NONLOCAL/);
  assert.throws(() => net.Socket.prototype.connect([{ host: '203.0.113.1', port: 443 }]), /NONLOCAL/);
  assert.throws(() => dns.lookup('example.invalid'), /NONLOCAL/);
  assert.equal(connections, 0);
});

test('the CommonJS guard loads under require and keeps the runner\'s containment and ignore checks', () => {
  const directory = join(scratch, 'guard');
  mkdirSync(directory, { recursive: true });
  const path = join(directory, 'guard.cjs');
  writeFileSync(path, guardSource());
  const guard = createRequire(import.meta.url)(path);
  assert.equal(guard.sha256(Buffer.from('x')), sha256(Buffer.from('x')));
  assert.equal(guard.canonical({ b: 1, a: [2] }), canonical({ b: 1, a: [2] }));
  assert.throws(() => guard.contained(repository, '../outside'), /outside repository/);
  const link = join(directory, 'link'); symlinkSync(scratch, link);
  assert.throws(() => guard.contained(repository, join(link, 'output')), /symlink/);
  assert.throws(() => guard.ignoredDirectory(repository, 'scripts/lms/unignored-output'), /Command failed/);
  assert.equal(guard.ignoredDirectory(repository, `${evidencePath}/unit`), join(repository, evidencePath, 'unit'));
  assert.throws(() => guard.assertSame({ a: 1 }, { a: 2 }, 'value'), /value changed/);
  guard.assertSame({ a: 1, b: 2 }, { b: 2, a: 1 }, 'value');
});
