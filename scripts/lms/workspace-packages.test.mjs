import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const json = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
const packagePath = join(root, 'packages/typescript-config');
const manifest = json('packages/typescript-config/package.json');
const packageRequire = createRequire(join(packagePath, 'package.json'));
// Reuse the existing direct compiler dependency for this repository-level harness.
const ts = createRequire(join(root, 'apps/csrm/package.json'))('typescript');

function config(exportName, consumer = join(root, 'packages/second-consumer'), overrides = {}) {
  const result = ts.parseJsonConfigFileContent({
    extends: packageRequire.resolve(`${manifest.name}/${exportName}`),
    compilerOptions: { types: [], ...overrides },
    files: ['fixture.ts'],
  }, ts.sys, consumer);
  assert.deepEqual(result.errors, []);
  return result;
}

function diagnostics(parsed, source) {
  const file = parsed.fileNames[0];
  const host = ts.createCompilerHost(parsed.options);
  const original = host.getSourceFile.bind(host);
  host.getSourceFile = (path, languageVersion, onError, shouldCreateNewSourceFile) =>
    path === file ? ts.createSourceFile(path, source, languageVersion, true)
      : original(path, languageVersion, onError, shouldCreateNewSourceFile);
  host.writeFile = () => assert.fail('Configuration fixtures must never emit files');
  return ts.getPreEmitDiagnostics(ts.createProgram(parsed.fileNames, parsed.options, host));
}

test('pnpm discovers the private config package alongside existing applications', () => {
  const discovered = JSON.parse(execFileSync('pnpm', ['list', '--recursive', '--depth', '-1', '--json'], {
    cwd: root, encoding: 'utf8', timeout: 30_000,
  }));
  assert.ok(discovered.some(entry => entry.name === manifest.name && resolve(entry.path) === resolve(packagePath)));
  for (const app of ['apps/backend', 'apps/csrm']) {
    assert.ok(discovered.some(entry => resolve(entry.path) === resolve(root, app)), `${app} remains discoverable`);
  }
  assert.equal(manifest.private, true);
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
    assert.deepEqual(manifest[field] ?? {}, {});
  }
});

test('workspace adds only the package glob and preserves build permissions and version overrides', () => {
  const workspace = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
  assert.equal(workspace.replace('  - packages/*\n', ''), `packages:
  - apps/*
allowBuilds:
  '@swc/core': true
  better-sqlite3: true
  core-js-pure: true
  esbuild: true
  sharp: true
overrides:
  '@types/react': 19.2.7
  '@types/react-dom': 19.2.3
  tar: 7.5.22
  js-yaml: 4.3.2
  nodemailer: 9.1.1
  sharp: 0.35.4
`);
  const { tasks } = json('turbo.json');
  for (const name of ['build', 'lint', 'typecheck', 'test']) {
    assert.ok(tasks[name].dependsOn.includes(`^${name}`));
    assert.match(json('package.json').scripts[name], new RegExp(`^turbo run ${name}$`));
  }
});

test('real package exports resolve both configs and reject unregistered entry points', () => {
  assert.deepEqual(manifest.exports, { './base.json': './base.json', './nextjs.json': './nextjs.json' });
  for (const name of ['base.json', 'nextjs.json']) {
    assert.equal(packageRequire.resolve(`${manifest.name}/${name}`), join(packagePath, name));
  }
  for (const name of [manifest.name, `${manifest.name}/package.json`, `${manifest.name}/internal.json`]) {
    assert.throws(() => packageRequire.resolve(name), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
  }
});

test('base export compiles a second consumer and rejects implicit any and strict null violations', () => {
  const parsed = config('base.json');
  assert.equal(parsed.options.strict, true);
  assert.equal(parsed.options.noImplicitAny, true);
  assert.deepEqual(diagnostics(parsed, 'export const identity = (value: string): string => value;'), []);
  assert.deepEqual(diagnostics(parsed, 'export function identity(value) { return value; }').map(item => item.code), [7006]);
  assert.deepEqual(diagnostics(parsed, 'export const name: string = null;').map(item => item.code), [2322]);
});

test('Next extension preserves existing application compiler settings without consumer paths', () => {
  const next = config('nextjs.json');
  const app = json('apps/csrm/tsconfig.json');
  const { baseUrl, paths, ...existing } = app.compilerOptions;
  assert.equal(baseUrl, '.');
  assert.deepEqual(paths, { '@/*': ['./src/*'] });
  const expected = ts.convertCompilerOptionsFromJson(existing, root);
  assert.deepEqual(expected.errors, []);
  for (const [key, value] of Object.entries(expected.options)) assert.deepEqual(next.options[key], value, key);
  assert.equal(config('base.json').options.jsx, undefined);
  assert.equal(config('base.json').options.plugins, undefined);
  for (const name of ['base.json', 'nextjs.json']) {
    const raw = json(`packages/typescript-config/${name}`);
    for (const key of ['baseUrl', 'paths', 'rootDir', 'outDir', 'tsBuildInfoFile']) {
      assert.equal(raw.compilerOptions[key], undefined, `${name} must not own ${key}`);
    }
    for (const key of ['files', 'include', 'exclude']) assert.equal(raw[key], undefined);
  }
});

test('consumer-relative paths remain portable and malformed configuration fails', () => {
  for (const location of ['packages/second-consumer', 'apps/fixture with spaces']) {
    const consumer = join(root, location);
    const parsed = config('base.json', consumer, { baseUrl: '.', paths: { '@/*': ['./src/*'] } });
    assert.equal(parsed.options.baseUrl, consumer);
    assert.equal(dirname(parsed.fileNames[0]), consumer);
    assert.deepEqual(parsed.options.paths, { '@/*': ['./src/*'] });
    assert.deepEqual(diagnostics(parsed, 'export const result: number = 1;'), []);
  }
  const invalid = ts.parseJsonConfigFileContent({
    extends: packageRequire.resolve(`${manifest.name}/base.json`),
    compilerOptions: { strict: 'yes' }, files: ['fixture.ts'],
  }, ts.sys, packagePath);
  assert.ok(invalid.errors.some(item => item.code === 5024));
});
