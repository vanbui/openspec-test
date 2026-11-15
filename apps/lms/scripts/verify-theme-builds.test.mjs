import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { appRoot, repository, safePath, validateTheme, outputDigest, requireManifest, assertRootTheme, requireBrowserReport, networkGuardSource, pendingCells } from './verify-theme-builds.mjs';

const temporary = join(appRoot, '.tmp');
// Validate before creating disposable test fixtures. No OS temporary directories.
safePath(repository, temporary);
mkdirSync(temporary, { recursive: true });
function fixture(fn) {
  const root = mkdtempSync(join(temporary, 'theme-unit-'));
  safePath(repository, root);
  try { return fn(root); } finally { rmSync(root, { recursive: true, force: true }); }
}

test('default EdBright and exact deployment choices; blank and invalid are refused', () => {
  assert.equal(validateTheme(undefined), 'edbright');
  for (const value of ['edbright', 'bproton']) assert.equal(validateTheme(value), value);
  for (const value of ['', ' ', 'BProton', 'bproton ', 'other']) assert.throws(() => validateTheme(value), /IDAMBOX_LMS_THEME/);
});
test('output, temp and profile escapes fail containment', () => {
  for (const name of ['build', 'temp', 'profiles']) {
    assert.throws(() => safePath(repository, join(repository, '..', name)), /outside repository/);
    assert.throws(() => safePath(repository, repository), /outside repository/);
  }
});
test('output, temp and profile symlinks are refused even when the destination is ignored', () => fixture((root) => {
  const destination = join(root, 'real'); mkdirSync(destination);
  for (const name of ['build', 'temp', 'profiles']) {
    const link = join(root, name); symlinkSync(destination, link);
    assert.throws(() => safePath(repository, join(link, 'child')), /Symlink/);
  }
  const dangling = join(root, 'dangling'); symlinkSync(join(root, 'absent'), dangling);
  assert.throws(() => safePath(repository, dangling), /Symlink/);
}));
test('unignored outputs are refused', () => {
  assert.throws(() => safePath(repository, join(appRoot, 'theme-proof-output')), /Unignored/);
});
test('all recursive output descendants are checked for symlinks', () => fixture((root) => {
  const output = join(root, 'build'); mkdirSync(output); writeFileSync(join(output, 'BUILD_ID'), 'installed-build');
  assert.match(outputDigest(repository, output), /^[a-f0-9]{64}$/);
  symlinkSync(join(output, 'BUILD_ID'), join(output, 'linked'));
  assert.throws(() => outputDigest(repository, output), /Symlink/);
}));
test('requires independent per-theme manifests and matching output/provenance', () => fixture((root) => {
  const output = join(root, 'build'); mkdirSync(output); writeFileSync(join(output, 'BUILD_ID'), 'one');
  const path = join(root, 'edbright-build.json');
  assert.throws(() => requireManifest(repository, path, 'edbright', output), /Missing per-theme/);
  const manifest = { theme: 'edbright', output, revision: 'revision', tree: 'tree', workingTreeDigest: 'a'.repeat(64), environmentNames: ['LMS_NEXT_DIST_DIR'], outputDigest: outputDigest(repository, output) };
  writeFileSync(path, JSON.stringify(manifest));
  assert.equal(requireManifest(repository, path, 'edbright', output).theme, 'edbright');
  assert.throws(() => requireManifest(repository, path, 'bproton', output), /Invalid per-theme/);
  assert.throws(() => requireManifest(repository, join(root, 'bproton-build.json'), 'bproton', output), /Missing per-theme/);
  writeFileSync(join(output, 'BUILD_ID'), 'tampered');
  assert.throws(() => requireManifest(repository, path, 'edbright', output), /Invalid per-theme/);
}));
test('browser report requires two real sign-in passes and eight explicitly pending cells', () => fixture((root) => {
  const path = join(root, 'report.json');
  assert.throws(() => requireBrowserReport(repository, path), /Missing browser/);
  const stats = { expected: 2, skipped: 8, unexpected: 0, flaky: 0 };
  writeFileSync(path, JSON.stringify({ stats, errors: [] }));
  assert.deepEqual(requireBrowserReport(repository, path), stats);
  for (const change of [{ expected: 0 }, { expected: 10, skipped: 0 }, { unexpected: 1 }, { flaky: 1 }]) {
    writeFileSync(path, JSON.stringify({ stats: { ...stats, ...change }, errors: [] }));
    assert.throws(() => requireBrowserReport(repository, path), /Incomplete browser/);
  }
}));
test('post-build environment changing the served root is a failure, for both themes', () => {
  for (const theme of ['edbright', 'bproton']) {
    assert.doesNotThrow(() => assertRootTheme(`<html lang="en" data-theme="${theme}"><body>Sign in</body></html>`, theme));
    const changed = theme === 'edbright' ? 'bproton' : 'edbright';
    assert.throws(() => assertRootTheme(`<html data-theme="${changed}">`, theme), /Post-build root theme changed/);
    assert.throws(() => assertRootTheme(`<html><body data-theme="${theme}">`, theme), /Post-build root theme changed/);
  }
});
test('network preload rejects remote TCP, DNS and datagrams without opening sockets', () => {
  let connected = 0;
  class Socket { connect() { connected++; } }
  const net = { Socket };
  const dns = { lookup() {} };
  const dgram = { createSocket() {} };
  runInNewContext(networkGuardSource(), { require: (name) => ({ 'node:net': net, 'node:dns': dns, 'node:dgram': dgram })[name] });
  assert.throws(() => new Socket().connect({ host: 'example.com', port: 443 }), /NONLOCAL/);
  assert.throws(() => new Socket().connect(443, '1.1.1.1'), /NONLOCAL/);
  assert.throws(() => new Socket().connect({ path: '/tmp/socket' }), /NONLOCAL/);
  assert.throws(() => dns.lookup('example.com'), /NONLOCAL/);
  assert.throws(() => dgram.createSocket('udp4'), /DATAGRAM/);
  assert.equal(connected, 0);
});
test('dependent acceptance is explicitly pending', () => {
  assert.equal(pendingCells.length, 4);
  assert.ok(pendingCells.every((cell) => /05-06/.test(cell)));
});
test('browser spec compiles with strict TypeScript without executing a browser', () => fixture((root) => {
  const require = createRequire(join(appRoot, 'package.json'));
  const config = join(root, 'tsconfig.json');
  writeFileSync(config, JSON.stringify({ compilerOptions: { target: 'ES2022', lib: ['dom', 'dom.iterable', 'es2022'], strict: true, noEmit: true, skipLibCheck: true, esModuleInterop: true, module: 'esnext', moduleResolution: 'bundler' }, files: [join(appRoot, 'e2e/themes.spec.ts')] }));
  const result = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--project', config], { cwd: appRoot, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const source = readFileSync(join(appRoot, 'e2e/themes.spec.ts'), 'utf8');
  assert.match(source, /test\.skip\(!enabled/);
}));
