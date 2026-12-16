import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const appRoot = fileURLToPath(new URL('..', import.meta.url));
const script = new URL('pdf-resources.mjs', import.meta.url).href;

test('several processes can copy the PDF resources at once', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'lms-pdf-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'package.json'), '{}');
  await symlink(join(appRoot, 'node_modules'), join(root, 'node_modules'), 'junction');
  const copy = () => promisify(execFile)(process.execPath,
    ['--input-type=module', '-e', `const { preparePdfResources } = await import(${JSON.stringify(script)}); for (let i = 0; i < 5; i += 1) preparePdfResources(${JSON.stringify(root)});`]);
  await Promise.all(Array.from({ length: 6 }, copy));
  const files = await readdir(join(root, 'public/pdfjs'), { recursive: true });
  assert.ok(files.includes('pdf.worker.min.mjs'));
  assert.ok(files.some((name) => name.startsWith('cmaps')) && files.some((name) => name.startsWith('wasm')));
  assert.deepEqual(files.filter((name) => name.endsWith('.tmp')), []);
});
