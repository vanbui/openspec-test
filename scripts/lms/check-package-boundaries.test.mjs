import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkPackageBoundaries } from './check-package-boundaries.mjs';
import config from '../../packages/eslint-config/index.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const packageDirectory = fileURLToPath(new URL('../../packages/eslint-config/', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('../../packages/eslint-config/package.json', import.meta.url), 'utf8'));
const fixture = source => ({ 'packages/example/src/index.ts': source });
const rules = source => checkPackageBoundaries(fixture(source), ['@idambox/csrm']).map(item => item.rule);

test('shared configuration resolves through its registered exports without external dependencies', async () => {
  const require = createRequire(`${packageDirectory}package.json`);
  assert.equal(manifest.private, true);
  assert.deepEqual(manifest.exports, { '.': './index.mjs', './semantic-styles': './semantic-styles.mjs' });
  assert.equal(require.resolve('@idambox/eslint-config'), `${packageDirectory}index.mjs`);
  // import() takes a URL; a resolved Windows path (C:\...) is not one.
  const entry = pathToFileURL(require.resolve('@idambox/eslint-config')).href;
  assert.equal((await import(entry)).default, config);
  assert.deepEqual(Object.keys(await import(entry)), ['default']);
  assert.ok(Object.isFrozen(config));
  assert.ok(Object.isFrozen(config.rules));
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) assert.deepEqual(manifest[field] ?? {}, {});
  // 02-09 registers the semantic-styles rule (approved web-packages record); nothing else is reachable.
  assert.equal(require.resolve('@idambox/eslint-config/semantic-styles'), `${packageDirectory}semantic-styles.mjs`);
  for (const entry of ['index.mjs', 'package.json', 'semantic-styles.mjs']) {
    assert.throws(() => require.resolve(`@idambox/eslint-config/${entry}`), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
  }
});

test('package-local, shared-package, built-in and injected-schema imports are allowed', () => {
  assert.deepEqual(rules(`
    import './local.js';
    import type { Schema } from './schema-fixture';
    export { helper } from '../helper.js';
    import { readFile } from 'node:fs';
    import { makeClient } from '@idambox/strapi-client';
    const load = () => import('./optional.js');
    const legacy = require('openapi-fetch');
    export const client = <Schema>() => makeClient<Schema>();
  `), []);
});

test('static, side-effect, type-only, re-export and CommonJS application imports fail', () => {
  for (const source of [
    `import '../../../apps/csrm/app/page';`,
    `import type { paths } from '../../../apps/csrm/src/lib/api/generated/schema';`,
    `export * from '@idambox/csrm';`,
    `export { value } from '@idambox/csrm/internal';`,
    `const value = require('@idambox/csrm');`,
    `import value = require('@idambox/csrm');`,
    `const value = import('@idambox/csrm');`,
    `const value = require.resolve('@idambox/csrm');`,
    `import { value } /* comment */ from /* comment */ 'apps/backend/src/index';`,
  ]) assert.deepEqual(rules(source), ['applicationImports'], source);
});

test('consumer aliases, generated schemas and foreign dependency trees fail', () => {
  for (const [specifier, expected] of [
    ['@/lib/api/client', 'consumerAliases'], ['~/auth', 'consumerAliases'],
    ['#consumer-schema', 'consumerAliases'], ['src/lib/auth', 'consumerAliases'],
    ['./generated/schema', 'generatedConsumerSchemas'],
    ['./__generated__/api', 'generatedConsumerSchemas'], ['./schema.d.ts', 'generatedConsumerSchemas'],
    ['../node_modules/next/index.js', 'foreignDependencyTrees'],
    ['../../../scripts/consumer.js', 'applicationImports'],
    ['/outside/module.js', 'applicationImports'], ['file:///outside/module.js', 'applicationImports'],
  ]) assert.deepEqual(rules(`import type { value } from '${specifier}';`), [expected], specifier);
});

test('computed, escaped and interpolated module loads fail closed', () => {
  for (const source of [
    `import(moduleName)`, `require(prefix + '/module')`, `require.resolve(moduleName)`,
    'import(`@csrm/${name}`)', `import('@csrm/' + 'web')`,
    String.raw`import '@\u002fconsumer';`,
    String.raw`export * from '\u0040csrm/web';`,
  ]) assert.deepEqual(rules(source), ['nonliteralModuleLoads'], source);
  assert.deepEqual(rules('const message = `value: ${import("@idambox/csrm")}`;'), ['applicationImports']);
  assert.deepEqual(rules('const message = `outer ${`inner ${require("@idambox/csrm")}`}`;'), ['applicationImports']);
  assert.deepEqual(rules('import(`./local.js`)'), []);
});

test('comments, ordinary strings and template text do not count as imports', () => {
  assert.deepEqual(rules(`
    // import '@idambox/csrm';
    /* export * from '@/schema'; */
    const example = "import '@idambox/csrm'";
    const text = \`require('@idambox/csrm')\`;
    const label = { from: '@idambox/csrm' };
  `), []);
});

test('package metadata cannot depend on applications, even through dependency aliases', () => {
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, version] of [
      ['@idambox/csrm', 'workspace:*'], ['alias', 'file:../../apps/csrm'],
      ['alias', 'link:../../apps/backend'], ['alias', 'npm:@idambox/csrm@1.0.0'],
    ]) {
      const errors = checkPackageBoundaries({
        'packages/example/package.json': JSON.stringify({ [field]: { [name]: version } }),
      }, ['@idambox/csrm']);
      assert.ok(errors.length > 0, `${field}: ${name} ${version}`);
    }
  }
});

test('configuration aliases, export targets and project references cannot reach consumers', () => {
  const cases = [
    ['tsconfig.json', { extends: '../../apps/csrm/tsconfig.json' }],
    ['tsconfig.build.json', { references: [{ path: '../../apps/csrm' }] }],
    ['tsconfig.json', { compilerOptions: { paths: { 'hidden/*': ['../../apps/csrm/src/*'] } } }],
    ['tsconfig.json', { compilerOptions: { baseUrl: '../../apps/csrm' } }],
    ['base.json', { compilerOptions: { paths: { 'hidden/*': ['../../apps/csrm/src/*'] } } }],
    ['tsconfig.json', { include: ['../../apps/csrm/src/**/*.ts'] }],
    ['tsconfig.json', { compilerOptions: { typeRoots: ['../../apps/csrm/node_modules/@types'] } }],
    ['package.json', { imports: { '#local': '../../apps/csrm/src/index.ts' } }],
    ['package.json', { exports: { '.': { types: '../../apps/csrm/src/lib/api/generated/schema.d.ts' } } }],
  ];
  for (const [name, value] of cases) {
    assert.ok(checkPackageBoundaries({ [`packages/example/${name}`]: JSON.stringify(value) }).length > 0, JSON.stringify(value));
  }
  assert.deepEqual(checkPackageBoundaries({
    'packages/example/package.json': JSON.stringify({ exports: { '.': './src/index.ts' }, dependencies: { next: '16.3.6' } }),
    'packages/example/tsconfig.json': JSON.stringify({ extends: '@idambox/typescript-config/base.json', compilerOptions: { baseUrl: '.' }, include: ['src/**/*.ts'] }),
  }), []);
});

test('diagnostics contain only relative file, line and rule, never source content', () => {
  assert.deepEqual(checkPackageBoundaries(fixture('\n\nimport "@idambox/csrm/private-value";'), ['@idambox/csrm']), [
    { file: 'packages/example/src/index.ts', line: 3, rule: 'applicationImports' },
  ]);
  assert.throws(() => checkPackageBoundaries({ '../outside.ts': '' }), /repository-relative/);
  assert.throws(() => checkPackageBoundaries({ 'packages/example/package.json': '{' }), SyntaxError);
});

test('package build, typecheck and lint commands execute from the package directory', () => {
  assert.deepEqual(Object.keys(manifest.scripts), ['build', 'typecheck', 'lint', 'test']);
  for (const name of ['build', 'typecheck', 'lint']) {
    const [executable, ...args] = manifest.scripts[name].split(' ');
    assert.equal(executable, 'node');
    const result = spawnSync(process.execPath, args, { cwd: packageDirectory, encoding: 'utf8' });
    assert.equal(result.status, 0, `${name}: ${result.stderr}`);
    if (name === 'lint') {
      const evidence = JSON.parse(result.stdout);
      assert.equal(evidence.packages, 1);
      assert.ok(evidence.files >= 2);
      assert.equal(evidence.violations, 0);
    }
  }
  // 02-09 adds the semantic-styles rule's own tests.
  assert.equal(manifest.scripts.test, 'node --test ../../scripts/lms/check-package-boundaries.test.mjs semantic-styles.test.mjs');
});

test('CLI checks the workspace and rejects invalid scope or missing packages', () => {
  const command = 'scripts/lms/check-package-boundaries.mjs';
  const good = spawnSync(process.execPath, [command], { cwd: root, encoding: 'utf8' });
  assert.equal(good.status, 0, good.stderr);
  assert.ok(JSON.parse(good.stdout).packages >= 2);
  for (const args of [ ['--package', 'apps/csrm'], ['--package', 'packages/../apps'], ['--unknown'], ['--package', 'packages/missing-fixture'] ]) {
    const bad = spawnSync(process.execPath, [command, ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.equal(bad.stdout, '');
    assert.doesNotMatch(bad.stderr, /ENOENT|\/Users\/|\/home\//);
  }
});
