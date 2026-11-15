import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

export const manifestPath = 'apps/csrm/e2e/phase2-visual.manifest.json';
export const evidencePath = '.planning/workstreams/lms/phases/02-shared-platform-packages-and-the-job-runner/evidence';
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
export function manifestDigest(manifest) {
  const { manifestDigest: _digest, ...content } = manifest;
  return sha256(canonical(content));
}
function check(condition, reason) { if (!condition) throw new Error(reason); }
export function safeId(id) {
  check(typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/.test(id), `Invalid evidence identifier: ${id}`);
  return id;
}
export function cellsFor(manifest) {
  return manifest.states.flatMap((state) => manifest.viewports.flatMap((viewport) => manifest.colorPreferences.map((colorPreference) => ({
    id: `${state.id}-${viewport.width}x${viewport.height}-${colorPreference}`, state: state.id, viewport, colorPreference,
  }))));
}
export function loadManifest(root) {
  const manifest = JSON.parse(readFileSync(join(root, manifestPath), 'utf8'));
  check(manifest.manifestDigest === manifestDigest(manifest), 'Manifest digest mismatch');
  check(canonical(manifest.viewports) === canonical([{ width: 375, height: 812 }, { width: 1440, height: 900 }]), 'Manifest viewport matrix is incomplete');
  check(canonical(manifest.colorPreferences) === canonical(['light', 'dark']) && manifest.deviceScaleFactor === 1, 'Manifest colour/scale matrix is incomplete');
  for (const coverage of ['requestor-shell', 'analyst-shell', 'list', 'form', 'detail', 'overlay', 'keyboard-focus', 'refusal', 'empty']) {
    check(manifest.states.some((state) => state.id === coverage), `Manifest missing state: ${coverage}`);
  }
  check(manifest.states.some((state) => state.actor === 'Requestor') && manifest.states.some((state) => state.actor === 'Security Analyst'), 'Manifest missing actor');
  for (const state of manifest.states) safeId(state.id);
  check(new Set(cellsFor(manifest).map(({ id }) => id)).size === cellsFor(manifest).length, 'Duplicate manifest cell');
  for (const [path, input] of Object.entries(manifest.inputs)) {
    check(!path.startsWith('/') && !path.split('/').includes('..') && !basename(path).startsWith('.env'), `Unsafe input path: ${path}`);
    check(/^[a-f0-9]{64}$/.test(input.sha256) && ['token', 'fixed'].includes(input.kind), `Invalid input record: ${path}`);
  }
  return manifest;
}
function walk(root, directory) {
  if (!existsSync(join(root, directory))) return [];
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    if (['node_modules', '.git', '.next'].includes(entry.name)) return [];
    const path = `${directory}/${entry.name}`;
    return entry.isDirectory() ? walk(root, path) : entry.isFile() ? [path] : [];
  });
}
export function liveInputs(root, manifest) {
  // Discover additions as well as changes, including the later extracted token package.
  const discovered = ['apps/csrm/app', 'apps/csrm/src', 'packages/design-tokens'].flatMap((directory) => walk(root, directory))
    .filter((path) => /\.(css|woff2?|ttf|otf)$/.test(path) || /\/theme\.[cm]?[jt]s$/.test(path));
  const configs = readdirSync(join(root, 'apps/csrm')).filter((name) => /^(?:tailwind|postcss)\.config\.[cm]?[jt]s$/.test(name)).map((name) => `apps/csrm/${name}`);
  const paths = new Set([...Object.keys(manifest.inputs), ...discovered, ...configs]);
  return Object.fromEntries([...paths].sort().map((path) => [path, existsSync(join(root, path)) ? sha256(readFileSync(join(root, path))) : null]));
}
function frozenInputs(manifest) { return Object.fromEntries(Object.entries(manifest.inputs).map(([path, input]) => [path, input.sha256])); }
function isToken(manifest, path) {
  return manifest.inputs[path]?.kind === 'token' || (path.startsWith('packages/design-tokens/') && /\.(css|woff2?|ttf|otf)$|\/theme\.[cm]?[jt]s$/.test(path));
}
export const exceptionsPath = 'apps/csrm/e2e/phase2-visual.exceptions.json';
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/**
 * Operator-reviewed changes to fixed inputs that carry no rendering input (for example credential plumbing in the
 * Playwright configuration). Each names the exact frozen and current digests and applies only to an after run of
 * the manifest it was written for; the manifest, before set, masks and thresholds never change.
 */
export function loadExceptions(root, manifest) {
  const path = join(root, exceptionsPath);
  if (!existsSync(path)) return [];
  const file = JSON.parse(readFileSync(path, 'utf8'));
  if (file.manifestDigest !== manifest.manifestDigest) return [];
  check(Array.isArray(file.exceptions), 'Invalid visual input exceptions');
  for (const exception of file.exceptions) {
    const input = manifest.inputs[exception?.path];
    check(input?.kind === 'fixed' && exception.frozen === input.sha256 && /^[a-f0-9]{64}$/.test(exception.current ?? '')
      && exception.current !== exception.frozen && typeof exception.reason === 'string' && exception.reason.trim().length >= 20
      && typeof exception.approvedBy === 'string' && exception.approvedBy.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(exception.date ?? ''),
    `Invalid visual input exception: ${exception?.path}`);
  }
  check(new Set(file.exceptions.map((exception) => exception.path)).size === file.exceptions.length, 'Duplicate visual input exception');
  return file.exceptions;
}
export function validateInputs(manifest, inputs, mode, exceptions = loadExceptions(repositoryRoot, manifest)) {
  const frozen = frozenInputs(manifest);
  const excepted = (path) => exceptions.some((exception) => exception.path === path && exception.current === inputs[path]);
  for (const path of new Set([...Object.keys(frozen), ...Object.keys(inputs)])) {
    check(inputs[path] === frozen[path] || (mode === 'after' && (isToken(manifest, path) || excepted(path))), `Input digest mismatch: ${path}`);
    check(inputs[path] === null || /^[a-f0-9]{64}$/.test(inputs[path] ?? ''), `Invalid input digest: ${path}`);
  }
}
export function treeDigest(root) {
  const paths = execFileSync('git', ['ls-files', '-c', '-o', '--exclude-standard', '-z'], { cwd: root, maxBuffer: 32 * 1024 * 1024 }).toString().split('\0')
    .filter((path) => path && !basename(path).startsWith('.env') && !path.startsWith(`${evidencePath}/`));
  return sha256(canonical(Object.fromEntries([...new Set(paths)].sort().map((path) => [path, existsSync(join(root, path)) && statSync(join(root, path)).isFile() ? sha256(readFileSync(join(root, path))) : null]))));
}

/** Decode the browser's non-interlaced 8-bit RGB/RGBA PNGs; compare pixels, never compression bytes. */
export function decodePng(png) {
  check(png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')), 'Invalid PNG signature');
  let width = 0; let height = 0; let channels = 0; let ended = false;
  const parts = [];
  for (let offset = 8; offset < png.length;) {
    check(offset + 12 <= png.length, 'Truncated PNG chunk');
    const length = png.readUInt32BE(offset); const type = png.toString('ascii', offset + 4, offset + 8);
    check(offset + length + 12 <= png.length, 'Truncated PNG data');
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      check(length === 13 && !width, 'Invalid PNG header');
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); channels = data[9] === 2 ? 3 : data[9] === 6 ? 4 : 0;
      check(width > 0 && height > 0 && width * height <= 40_000_000 && channels && data[8] === 8 && data[10] === 0 && data[11] === 0 && data[12] === 0, 'Unsupported PNG format');
    } else if (type === 'IDAT') parts.push(data);
    else if (type === 'IEND') { ended = true; break; }
    offset += length + 12;
  }
  check(ended && width && parts.length, 'Incomplete PNG');
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(parts), { maxOutputLength: (stride + 1) * height });
  check(raw.length === (stride + 1) * height, 'Invalid PNG scanline length');
  const decoded = Buffer.alloc(stride * height);
  const paeth = (a, b, c) => { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]; check(filter <= 4, 'Invalid PNG row filter');
    for (let x = 0; x < stride; x += 1) {
      const index = y * stride + x;
      const left = x >= channels ? decoded[index - channels] : 0;
      const above = y ? decoded[index - stride] : 0;
      const upperLeft = y && x >= channels ? decoded[index - stride - channels] : 0;
      decoded[index] = (raw[y * (stride + 1) + x + 1] + [0, left, above, Math.floor((left + above) / 2), paeth(left, above, upperLeft)][filter]) & 255;
    }
  }
  const pixels = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    decoded.copy(pixels, i * 4, i * channels, i * channels + 3);
    pixels[i * 4 + 3] = channels === 4 ? decoded[i * channels + 3] : 255;
  }
  return { width, height, pixels };
}
export function comparePng(before, after) {
  const a = decodePng(before); const b = decodePng(after);
  if (a.width !== b.width || a.height !== b.height) return { equal: false, differingPixels: Math.max(a.width * a.height, b.width * b.height), dimensionsMatch: false };
  let differingPixels = 0;
  for (let i = 0; i < a.pixels.length; i += 4) if (!a.pixels.subarray(i, i + 4).equals(b.pixels.subarray(i, i + 4))) differingPixels += 1;
  return { equal: differingPixels === 0, differingPixels, dimensionsMatch: true };
}
export function runDirectory(root, id, mode) { return join(root, evidencePath, safeId(id), 'visual', mode); }
function readRun(root, manifest, id, mode) {
  const directory = runDirectory(root, id, mode);
  const run = JSON.parse(readFileSync(join(directory, 'run.json'), 'utf8'));
  check(run.mode === mode && run.runId === id, `Run identity mismatch: ${id}`);
  check(run.manifestDigest === manifest.manifestDigest, `Run manifest digest mismatch: ${id}`);
  validateInputs(manifest, run.inputDigests, mode, loadExceptions(root, manifest));
  check(run.browserName === manifest.browser.name && run.browserVersion === manifest.browser.version, 'Browser expectation mismatch');
  check(canonical(run.platform) === canonical(manifest.platform) && canonical(run.environment) === canonical(manifest.environment), 'Platform/build expectation mismatch');
  check(/^[a-f0-9]{40,64}$/.test(run.gitHead) && /^[a-f0-9]{64}$/.test(run.treeDigest) && typeof run.command === 'string' && run.command.length > 0, 'Missing run provenance');
  const expected = cellsFor(manifest);
  check(Array.isArray(run.cells) && run.cells.length === expected.length, `Missing cell coverage: ${id}`);
  check(new Set(run.cells.map((cell) => cell.id)).size === expected.length, `Duplicate cell coverage: ${id}`);
  for (const cell of expected) {
    const record = run.cells.find((entry) => entry.id === cell.id);
    check(record && canonical(record.cell) === canonical(cell), `Missing or changed cell: ${cell.id}`);
    check(record.image === `${cell.id}.png`, `Unexpected image path: ${cell.id}`);
    const path = join(directory, record.image);
    check(existsSync(path) && statSync(path).isFile() && statSync(path).size > 0, `Absent/empty image: ${cell.id}`);
    const png = readFileSync(path); const image = decodePng(png);
    check(image.width === cell.viewport.width && image.height === cell.viewport.height, `Image dimensions mismatch: ${cell.id}`);
    check(record.sha256 === sha256(png), `Image digest mismatch: ${cell.id}`);
    check(record.fontsReady === true && record.stable === true && record.colorScheme === 'light', `Readiness proof missing: ${cell.id}`);
  }
  return { run, directory };
}
export function verifyBefore(root, id) {
  const manifest = loadManifest(root);
  if (!id) {
    const base = join(root, evidencePath);
    check(existsSync(base), 'No before evidence runs exist');
    id = readdirSync(base).filter((entry) => existsSync(join(base, entry, 'visual/before/run.json')))
      .sort((a, b) => statSync(join(base, b, 'visual/before/run.json')).mtimeMs - statSync(join(base, a, 'visual/before/run.json')).mtimeMs)[0];
    check(id, 'No completed before evidence runs exist');
  }
  return { manifest, ...readRun(root, manifest, id, 'before') };
}
export function verifyAfter(root, beforeId, afterId) {
  const before = verifyBefore(root, beforeId);
  const after = readRun(root, before.manifest, afterId, 'after');
  check(after.run.beforeRun === beforeId, 'After run points to a different before run');
  const report = JSON.parse(readFileSync(join(after.directory, 'diff.json'), 'utf8'));
  check(report.beforeRun === beforeId && report.afterRun === afterId && report.manifestDigest === before.manifest.manifestDigest && report.tolerance === 0, 'Diff provenance mismatch');
  check(Array.isArray(report.cells) && report.cells.length === before.run.cells.length && new Set(report.cells.map((cell) => cell.id)).size === before.run.cells.length, 'Diff coverage mismatch');
  for (const cell of before.run.cells) {
    const result = comparePng(readFileSync(join(before.directory, cell.image)), readFileSync(join(after.directory, cell.image)));
    const recorded = report.cells.find((entry) => entry.id === cell.id);
    check(recorded && canonical(recorded.result) === canonical(result), `Diff result mismatch: ${cell.id}`);
    check(result.equal && result.differingPixels === 0, `Unexplained visual difference: ${cell.id} (${result.differingPixels} pixels)`);
  }
  return after;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    const [mode, first, second, ...rest] = process.argv.slice(2);
    check(!rest.length && ((mode === '--before' && !second) || (mode === '--after' && first && second)), 'Usage: verify-visual-evidence.mjs --before [run-id] | --after <before-run> <after-run>');
    const { run } = mode === '--before' ? verifyBefore(root, first) : verifyAfter(root, first, second);
    console.log(`Visual evidence verified: ${run.mode} ${run.runId}, ${run.cells.length} cells`);
  } catch (error) { console.error(`Visual evidence failed: ${error.message}`); process.exitCode = 1; }
}
