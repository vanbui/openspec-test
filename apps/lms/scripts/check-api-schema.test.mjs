import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { checkApiSchema } from './check-api-schema.mjs';

const app = fileURLToPath(new URL('../', import.meta.url));
const root = resolve(app, '.tmp');
const cli = fileURLToPath(new URL('../bin/cli.js', import.meta.resolve('openapi-typescript')));

async function fixture(run) {
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(resolve(root, 'schema-test-'));
  try {
    const specification = resolve(directory, 'specification.json');
    const output = resolve(directory, 'schema.d.ts');
    const temporaryRoot = resolve(directory, 'check');
    const schema = { openapi: '3.0.3', info: { title: 'Disposable contract', version: '1' }, paths: {},
      components: { schemas: { Entry: { type: 'object', properties: { title: { type: 'string' } } } } } };
    await writeFile(specification, JSON.stringify(schema));
    execFileSync(process.execPath, [cli, specification, '-o', output], {
      cwd: app,
      env: { ...process.env, TMPDIR: directory, TMP: directory, TEMP: directory },
      stdio: 'pipe',
    });
    await run({ specification, output, temporaryRoot }, schema);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('accepts valid uncommitted output without changing its bytes and cleans candidates', async () => {
  await fixture(async options => {
    const before = await readFile(options.output);
    assert.deepEqual(await checkApiSchema(options), { status: 'current' });
    assert.deepEqual(await readFile(options.output), before);
    assert.deepEqual(await readdir(options.temporaryRoot), []);
  });
});

test('rejects stale declarations without repairing them and cleans candidates', async () => {
  await fixture(async options => {
    await writeFile(options.output, '// stale disposable output\n');
    await assert.rejects(checkApiSchema(options), /declarations are stale/);
    assert.equal(await readFile(options.output, 'utf8'), '// stale disposable output\n');
    assert.deepEqual(await readdir(options.temporaryRoot), []);
  });
});

test('altered disposable specification fails, restoring it passes without touching the shared spec', async () => {
  await fixture(async (options, schema) => {
    const original = await readFile(options.specification);
    schema.components.schemas.Entry.properties.title.type = 'number';
    await writeFile(options.specification, JSON.stringify(schema));
    await assert.rejects(checkApiSchema(options), /declarations are stale/);
    await writeFile(options.specification, original);
    await checkApiSchema(options);
    assert.deepEqual(await readdir(options.temporaryRoot), []);
  });
});

test('rejects remote references without fetching and cleans candidates', async () => {
  await fixture(async (options, schema) => {
    schema.components.schemas.Entry = { $ref: 'https://invalid.example/schema.json' };
    await writeFile(options.specification, JSON.stringify(schema));
    await assert.rejects(checkApiSchema(options), /document-local schema references/);
    assert.deepEqual(await readdir(options.temporaryRoot), []);
  });
});
