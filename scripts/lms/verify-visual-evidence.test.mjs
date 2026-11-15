import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { cellsFor, comparePng, exceptionsPath, liveInputs, loadExceptions, loadManifest, manifestDigest, manifestPath, runDirectory, safeId, sha256, validateInputs, verifyAfter, verifyBefore } from './verify-visual-evidence.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
// The frozen inputs as they were when the manifest was last committed; token edits (02-08) change the live tree.
// Untracked inputs (the installed Tailwind CSS) are read from disk.
const frozenRevision = execFileSync('git', ['log', '-1', '--format=%H', '--', manifestPath], { cwd: repository, encoding: 'utf8' }).trim();
function frozenFile(path) {
  try { return execFileSync('git', ['show', `${frozenRevision}:${path}`], { cwd: repository, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return readFileSync(join(repository, path)); }
}
function frozenTree(manifest) {
  const root = mkdtempSync(join(temporary, 'frozen-'));
  for (const path of Object.keys(manifest.inputs)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), frozenFile(path));
  }
  return root;
}
const scratch = join(repository, '.tmp');
mkdirSync(scratch, { recursive: true });
const temporary = mkdtempSync(join(scratch, 'visual-evidence-test-'));
after(() => rmSync(temporary, { recursive: true, force: true }));
const frozen = JSON.parse(readFileSync(join(repository, manifestPath), 'utf8'));
const json = (path, value) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(value)); };
const crc32 = (data) => {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const label = Buffer.from(type); const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([label, data])));
  return Buffer.concat([length, label, data, crc]);
}
function png(width, height, shade = 0, filter = 0, level = 6, channels = 3) {
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = channels === 3 ? 2 : 6;
  const raw = Buffer.alloc((width * channels + 1) * height);
  const paeth = (a, b, c) => { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  const pixels = Buffer.from(Array.from({ length: width * channels * height }, (_, i) => channels === 4 && i % 4 === 3 ? 255 : (shade + i % channels * 17) & 255));
  const stride = width * channels;
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = filter;
    for (let x = 0; x < stride; x += 1) {
      const index = y * stride + x; const left = x >= channels ? pixels[index - channels] : 0;
      const up = y ? pixels[index - stride] : 0; const upperLeft = y && x >= channels ? pixels[index - stride - channels] : 0;
      raw[y * (stride + 1) + x + 1] = (pixels[index] - [0, left, up, Math.floor((left + up) / 2), paeth(left, up, upperLeft)][filter]) & 255;
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level })), chunk('IEND', Buffer.alloc(0))]);
}
const images = new Map(frozen.viewports.map(({ width, height }) => [`${width}x${height}`, png(width, height)]));
let sequence = 0;
function fixture(withAfter = false) {
  const root = join(temporary, `fixture-${sequence++}`); const manifest = structuredClone(frozen);
  json(join(root, manifestPath), manifest);
  const inputDigests = Object.fromEntries(Object.entries(manifest.inputs).map(([path, input]) => [path, input.sha256]));
  const cells = cellsFor(manifest).map((cell) => {
    const image = images.get(`${cell.viewport.width}x${cell.viewport.height}`);
    return { id: cell.id, cell, image: `${cell.id}.png`, sha256: sha256(image), fontsReady: true, stable: true, colorScheme: 'light' };
  });
  const run = (mode, id) => {
    const directory = runDirectory(root, id, mode); mkdirSync(directory, { recursive: true });
    for (const cell of cells) writeFileSync(join(directory, cell.image), images.get(`${cell.cell.viewport.width}x${cell.cell.viewport.height}`));
    const record = { runId: id, mode, beforeRun: mode === 'after' ? 'baseline' : undefined, gitHead: 'a'.repeat(40), treeDigest: 'b'.repeat(64), command: 'pnpm --dir apps/csrm exec playwright test e2e/phase2-visual.spec.ts --project=desktop', manifestDigest: manifest.manifestDigest, inputDigests: { ...inputDigests }, browserName: manifest.browser.name, browserVersion: manifest.browser.version, platform: manifest.platform, environment: manifest.environment, cells: structuredClone(cells) };
    json(join(directory, 'run.json'), record);
    return { directory, record, save: () => json(join(directory, 'run.json'), record) };
  };
  const before = run('before', 'baseline');
  const afterRun = withAfter ? run('after', 'candidate') : undefined;
  const diff = { beforeRun: 'baseline', afterRun: 'candidate', manifestDigest: manifest.manifestDigest, tolerance: 0, cells: cells.map(({ id }) => ({ id, result: { equal: true, differingPixels: 0, dimensionsMatch: true } })) };
  const saveDiff = () => json(join(afterRun.directory, 'diff.json'), diff);
  if (afterRun) saveDiff();
  return { root, manifest, before, after: afterRun, diff, saveDiff };
}

test('frozen manifest has 36 cells, matches its frozen inputs, and the live tree differs only in token inputs', () => {
  const manifest = loadManifest(repository);
  assert.equal(cellsFor(manifest).length, 36);
  validateInputs(manifest, liveInputs(frozenTree(manifest), manifest), 'before');
  validateInputs(manifest, liveInputs(repository, manifest), 'after');
});
test('complete before and after fixtures pass; latest completed before is selected', () => {
  const f = fixture(true);
  assert.equal(verifyBefore(f.root).run.runId, 'baseline');
  assert.equal(verifyAfter(f.root, 'baseline', 'candidate').run.cells.length, 36);
});
test('missing cell fails', () => {
  const f = fixture(); f.before.record.cells.pop(); f.before.save();
  assert.throws(() => verifyBefore(f.root, 'baseline'), /Missing cell/);
});
test('changed run manifest digest fails', () => {
  const f = fixture(); f.before.record.manifestDigest = 'f'.repeat(64); f.before.save();
  assert.throws(() => verifyBefore(f.root, 'baseline'), /manifest digest mismatch/);
});
test('changed manifest content without a new digest fails', () => {
  const f = fixture(); f.manifest.readiness.masks.push('main'); json(join(f.root, manifestPath), f.manifest);
  assert.throws(() => verifyBefore(f.root, 'baseline'), /Manifest digest mismatch/);
});
for (const kind of ['absent', 'empty']) test(`${kind} image fails`, () => {
  const f = fixture(); const path = join(f.before.directory, f.before.record.cells[0].image);
  if (kind === 'absent') rmSync(path); else writeFileSync(path, '');
  assert.throws(() => verifyBefore(f.root, 'baseline'), /Absent\/empty image/);
});
test('changed baseline input revision fails', () => {
  const f = fixture(); f.before.record.inputDigests['apps/csrm/app/globals.css'] = 'f'.repeat(64); f.before.save();
  assert.throws(() => verifyBefore(f.root, 'baseline'), /Input digest mismatch/);
});
test('after permits only token input changes and additions', () => {
  const f = fixture(true);
  f.after.record.inputDigests['apps/csrm/app/globals.css'] = 'f'.repeat(64);
  f.after.record.inputDigests['packages/design-tokens/bproton.css'] = 'e'.repeat(64); f.after.save();
  assert.doesNotThrow(() => verifyAfter(f.root, 'baseline', 'candidate'));
  f.after.record.inputDigests['apps/csrm/playwright.config.ts'] = 'e'.repeat(64); f.after.save();
  assert.throws(() => verifyAfter(f.root, 'baseline', 'candidate'), /Input digest mismatch/);
});
test('unexplained difference fails even with an accurate diff report', () => {
  const f = fixture(true); const cell = f.after.record.cells[0];
  const changed = png(cell.cell.viewport.width, cell.cell.viewport.height, 1);
  const original = readFileSync(join(f.before.directory, cell.image));
  writeFileSync(join(f.after.directory, cell.image), changed); cell.sha256 = sha256(changed); f.after.save();
  f.diff.cells[0].result = comparePng(original, changed); f.saveDiff();
  assert.throws(() => verifyAfter(f.root, 'baseline', 'candidate'), /Unexplained visual difference/);
  f.diff.cells[0].result = { equal: true, differingPixels: 0, dimensionsMatch: true }; f.saveDiff();
  assert.throws(() => verifyAfter(f.root, 'baseline', 'candidate'), /Diff result mismatch/);
});
test('image tampering and duplicate cells fail', () => {
  const f = fixture(); f.before.record.cells[0].sha256 = 'f'.repeat(64); f.before.save();
  assert.throws(() => verifyBefore(f.root, 'baseline'), /Image digest mismatch/);
  f.before.record.cells[0] = f.before.record.cells[1]; f.before.save();
  assert.throws(() => verifyBefore(f.root, 'baseline'), /Duplicate cell/);
});
test('matrix cannot be reduced even with a recalculated manifest digest', () => {
  const f = fixture(); f.manifest.colorPreferences = ['light']; f.manifest.manifestDigest = manifestDigest(f.manifest); json(join(f.root, manifestPath), f.manifest);
  assert.throws(() => verifyBefore(f.root, 'baseline'), /colour\/scale matrix/);
});
test('PNG comparison handles all row filters, alpha, different compression and dimensions', () => {
  const expected = png(5, 4, 9);
  for (const filter of [0, 1, 2, 3, 4]) {
    assert.equal(comparePng(expected, png(5, 4, 9, filter, 9)).differingPixels, 0);
    assert.equal(comparePng(expected, png(5, 4, 9, filter, 9, 4)).equal, true);
  }
  assert.equal(comparePng(expected, png(5, 4, 10)).differingPixels, 20);
  assert.equal(comparePng(expected, png(6, 4, 9)).dimensionsMatch, false);
  assert.throws(() => comparePng(expected, Buffer.from('invalid')), /PNG/);
});
test('run identifiers cannot escape evidence directories', () => {
  assert.throws(() => safeId('../outside'), /Invalid evidence identifier/);
  assert.throws(() => safeId(''), /Invalid evidence identifier/);
});

test('new unmanifested CSS and configuration cannot bypass the before gate', () => {
  const f = fixture();
  for (const path of Object.keys(f.manifest.inputs)) {
    mkdirSync(dirname(join(f.root, path)), { recursive: true });
    writeFileSync(join(f.root, path), frozenFile(path));
  }
  const input = 'apps/csrm/src/features/new-tokens.css';
  mkdirSync(dirname(join(f.root, input)), { recursive: true });
  writeFileSync(join(f.root, input), ':root {}');
  assert.throws(() => validateInputs(f.manifest, liveInputs(f.root, f.manifest), 'before'), /Input digest mismatch: apps\/csrm\/src\/features\/new-tokens\.css/);
  rmSync(join(f.root, input));
  writeFileSync(join(f.root, 'apps/csrm/tailwind.config.ts'), 'export default {}');
  assert.throws(() => validateInputs(f.manifest, liveInputs(f.root, f.manifest), 'before'), /Input digest mismatch: apps\/csrm\/tailwind\.config\.ts/);
});

test('a reviewed exception admits only its exact fixed-input change, only after, and only for its manifest', () => {
  const manifest = loadManifest(repository);
  const root = frozenTree(manifest);
  const path = 'apps/csrm/playwright.config.ts';
  const frozenDigest = manifest.inputs[path].sha256;
  const current = sha256('changed credential plumbing');
  const exception = { path, frozen: frozenDigest, current, changedBy: 'test', reason: 'credential plumbing only, no rendering input', approvedBy: 'operator', date: '2026-10-23' };
  const write = (value) => json(join(root, exceptionsPath), value);
  const inputs = { ...liveInputs(root, manifest), [path]: current };
  write({ manifestDigest: manifest.manifestDigest, exceptions: [exception] });
  const exceptions = loadExceptions(root, manifest);
  validateInputs(manifest, inputs, 'after', exceptions);
  assert.throws(() => validateInputs(manifest, inputs, 'before', exceptions), /Input digest mismatch: apps\/csrm\/playwright\.config\.ts/);
  assert.throws(() => validateInputs(manifest, { ...inputs, [path]: sha256('other') }, 'after', exceptions), /Input digest mismatch/);
  assert.throws(() => validateInputs(manifest, inputs, 'after', []), /Input digest mismatch/);
  write({ manifestDigest: 'f'.repeat(64), exceptions: [exception] });
  assert.deepEqual(loadExceptions(root, manifest), []);
  for (const invalid of [{ ...exception, frozen: sha256('stale') }, { ...exception, reason: 'short' }, { ...exception, approvedBy: '' },
    { ...exception, path: 'apps/csrm/app/globals.css', frozen: manifest.inputs['apps/csrm/app/globals.css'].sha256 }]) {
    write({ manifestDigest: manifest.manifestDigest, exceptions: [invalid] });
    assert.throws(() => loadExceptions(root, manifest), /Invalid visual input exception/);
  }
  write({ manifestDigest: manifest.manifestDigest, exceptions: [exception, exception] });
  assert.throws(() => loadExceptions(root, manifest), /Duplicate visual input exception/);
});
