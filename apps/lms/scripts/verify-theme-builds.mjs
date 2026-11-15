import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync, openSync, closeSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { cpus, totalmem, platform } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveLmsTheme } from '../../../packages/design-tokens/theme.mjs';

export const appRoot = fileURLToPath(new URL('../', import.meta.url));
export const repository = resolve(appRoot, '../..');
export const pendingCells = Object.freeze([
  'Authenticated dashboard/profile/classes/detail typography and semantic states (05-06)',
  'Desktop navigation, account menu and mobile drawer focus/geometry (05-06)',
  'Loading, empty, partial, error, refusal and long-content states (05-06)',
  'Authenticated 320px reflow, 200% zoom, keyboard and contrast parity (05-06/05-07)',
]);
export { resolveLmsTheme as validateTheme };

// Check existing ancestors before creating anything; reject even an in-repository symlink.
export function safePath(root, target, { ignored = true } = {}) {
  root = resolve(root); target = resolve(target);
  const rel = relative(root, target);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('Path outside repository or repository root refused');
  let current = resolve(sep);
  for (const part of target.split(sep).filter(Boolean)) {
    current = join(current, part);
    if (lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`Symlink path refused: ${current}`);
  }
  if (ignored) {
    const check = spawnSync('git', ['check-ignore', '--quiet', '--', target], { cwd: root });
    if (check.status !== 0) throw new Error(`Unignored output refused: ${target}`);
  }
  return target;
}
function directory(target) {
  safePath(repository, target);
  mkdirSync(target, { recursive: true, mode: 0o700 });
  return safePath(repository, target);
}
const hash = (value) => createHash('sha256').update(value).digest('hex');
function git(...args) {
  const result = spawnSync('git', args, { cwd: repository, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) throw new Error('Git provenance command failed');
  return result.stdout;
}
export function outputDigest(root, target) {
  safePath(root, target);
  const digest = createHash('sha256');
  function walk(path) {
    safePath(root, path);
    const stat = lstatSync(path);
    if (stat.isDirectory()) for (const name of readdirSync(path).sort()) walk(join(path, name));
    else if (stat.isFile()) digest.update(JSON.stringify([relative(target, path), hash(readFileSync(path))]));
    else throw new Error('Non-file build output refused');
  }
  walk(target);
  return digest.digest('hex');
}
function workingTreeDigest() {
  const paths = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter(Boolean);
  return hash([...new Set(paths)].sort().map((path) => {
    const absolute = resolve(repository, path);
    safePath(repository, absolute, { ignored: false });
    return [path, existsSync(absolute) ? hash(readFileSync(absolute)) : 'deleted'];
  }).map((entry) => JSON.stringify(entry)).join('\n'));
}
export function requireManifest(root, path, theme, output) {
  safePath(root, path);
  if (!existsSync(path)) throw new Error(`Missing per-theme manifest: ${theme}`);
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  if (manifest.theme !== theme || manifest.output !== output || !manifest.revision || !manifest.tree ||
      !/^[a-f0-9]{64}$/.test(manifest.workingTreeDigest ?? '') || !Array.isArray(manifest.environmentNames) ||
      manifest.outputDigest !== outputDigest(root, output)) throw new Error(`Invalid per-theme manifest: ${theme}`);
  return manifest;
}
export function requireBrowserReport(root, path) {
  safePath(root, path);
  if (!existsSync(path)) throw new Error('Missing browser proof report');
  const report = JSON.parse(readFileSync(path, 'utf8'));
  if (report.stats?.expected !== 2 || report.stats?.skipped !== 8 || report.stats?.unexpected !== 0 ||
      report.stats?.flaky !== 0 || report.errors?.length !== 0) throw new Error('Incomplete browser proof or pending cells counted as passed');
  return report.stats;
}

export function assertRootTheme(html, expected) {
  const root = /<html\b[^>]*>/i.exec(html)?.[0];
  if (!root || !new RegExp(`\\bdata-theme=["']${expected}["']`).test(root)) throw new Error(`Post-build root theme changed: expected ${expected}`);
}

// Node networking is restricted before framework code runs. Chromium is independently
// restricted at the request layer in the spec and has background networking disabled.
export function networkGuardSource() {
  return `const net = require('node:net'), dns = require('node:dns');
const local = h => ['localhost','127.0.0.1','::1','[::1]'].includes(h);
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function(...args) {
 const a = Array.isArray(args[0]) ? args[0] : args;
 const o = typeof a[0] === 'object' ? a[0] : {port:a[0],host:typeof a[1] === 'string' ? a[1] : 'localhost'};
 if (o.path || !local(o.host || 'localhost')) throw new Error('NONLOCAL_NETWORK_REFUSED');
 return connect.apply(this,args);
};
const lookup = dns.lookup;
dns.lookup = function(host,...args) { if (!local(host)) throw new Error('NONLOCAL_DNS_REFUSED'); return lookup.call(this,host,...args); };
for (const api of [dns, dns.promises].filter(Boolean)) {
 for (const name of Object.keys(api)) if (/^(resolve|reverse|lookupService)/.test(name) && typeof api[name] === 'function') api[name] = () => { throw new Error('NONLOCAL_DNS_REFUSED'); };
}
if (dns.promises) { const lookupAsync = dns.promises.lookup; dns.promises.lookup = function(host,...args) { if (!local(host)) throw new Error('NONLOCAL_DNS_REFUSED'); return lookupAsync.call(this,host,...args); }; }
const dgram = require('node:dgram'); dgram.createSocket = () => { throw new Error('DATAGRAM_REFUSED'); };
`;
}
function launch(binary, args, env, log) {
  safePath(repository, log);
  for (const key of ['TMPDIR', 'TMP', 'TEMP', 'XDG_CACHE_HOME']) safePath(repository, env[key]);
  const fd = openSync(log, 'wx', 0o600);
  const child = spawn(process.execPath, [binary, ...args], { cwd: appRoot, env, stdio: ['ignore', fd, fd] });
  closeSync(fd);
  child.completion = new Promise((accept, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? accept() : reject(new Error(`Child failed (${code ?? signal}); see ${relative(repository, log)}`)));
  });
  // Servers may exit before their readiness check; retain the rejection for awaiters.
  child.completion.catch(() => {});
  return child;
}
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
  try { await child.completion; } catch { /* Expected termination. */ } finally { clearTimeout(timer); }
}
async function freePort() {
  const server = createServer();
  await new Promise((yes, no) => { server.once('error', no); server.listen(0, '127.0.0.1', yes); });
  const port = server.address().port;
  await new Promise((yes, no) => server.close((error) => error ? no(error) : yes()));
  return port;
}
async function ready(url, child, theme) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) { await child.completion; throw new Error('Server exited'); }
    try {
      const response = await fetch(`${url}/sign-in`, { signal: AbortSignal.timeout(2000), redirect: 'manual' });
      if (response.ok) { assertRootTheme(await response.text(), theme); return; }
    } catch (error) { if (error.message.startsWith('Post-build')) throw error; }
    await new Promise((yes) => setTimeout(yes, 200));
  }
  throw new Error('Built LMS server readiness timed out');
}

export async function main() {
  // Refuse invalid caller input before resolving binaries, allocating outputs or building.
  resolveLmsTheme(process.env.IDAMBOX_LMS_THEME);
  for (const name of ['.env', '.env.local', '.env.production', '.env.production.local']) {
    if (existsSync(join(appRoot, name))) throw new Error('Local environment files refused for reproducible isolated builds');
  }
  const require = createRequire(join(appRoot, 'package.json'));
  const next = require.resolve('next/dist/bin/next');
  const playwright = require.resolve('@playwright/test/cli');
  const runId = `theme-proof-${randomUUID()}`;
  const run = directory(join(appRoot, '.tmp', runId));
  const temp = directory(join(run, 'temp'));
  const cache = directory(join(run, 'cache'));
  const guard = safePath(repository, join(run, 'network.cjs'));
  writeFileSync(guard, networkGuardSource(), { flag: 'wx', mode: 0o600 });
  const env = {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
    NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
    pnpm_config_verify_deps_before_run: 'false', TMPDIR: temp, TMP: temp, TEMP: temp, XDG_CACHE_HOME: cache,
    // HOME stays the operator's: a HOME inside the repository makes Next.js refuse the workspace root.
    HOME: process.env.HOME,
    NODE_OPTIONS: `--require=${JSON.stringify(guard)}`,
    LMS_AUTH_OIDC_ENABLED: 'false', LMS_DEV_IDENTITY: 'false',
  };
  // Resolve installed browser under the operator's normal environment, without installing it.
  const browser = require('@playwright/test').chromium;
  const executable = browser.executablePath();
  if (!existsSync(executable)) throw new Error('Installed Chromium missing; downloads prohibited');
  // Read the installed pnpm without the network guard but with downloads off, so the package manager shim uses its
  // cached release and never fetches one.
  // Windows starts the pnpm.cmd shim only through a shell; the query there is one constant string.
  const pnpmOptions = { cwd: appRoot, env: { ...process.env, COREPACK_ENABLE_NETWORK: '0' }, encoding: 'utf8' };
  const pnpmVersion = process.platform === 'win32'
    ? spawnSync('pnpm --version', { ...pnpmOptions, shell: true })
    : spawnSync('pnpm', ['--version'], pnpmOptions);
  if (pnpmVersion.status !== 0) throw new Error('Installed pnpm version unavailable');
  const provenance = { pnpm: pnpmVersion.stdout.trim(), host: { platform: platform(), cpu: cpus()[0]?.model, memory: totalmem() }, revision: git('rev-parse', 'HEAD').trim(), tree: git('rev-parse', 'HEAD^{tree}').trim(), workingTreeDigest: workingTreeDigest() };
  let idle;
  if (process.platform === 'darwin') {
    idle = spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' });
    await new Promise((yes, no) => { idle.once('spawn', yes); idle.once('error', no); });
  }
  // `next build` rewrites the git-ignored next-env.d.ts for its dist dir; put the developer's copy back afterwards.
  const nextEnvPath = join(appRoot, 'next-env.d.ts');
  const nextEnv = existsSync(nextEnvPath) ? readFileSync(nextEnvPath) : undefined;
  const builds = [];
  const proofs = [];
  try {
    for (const theme of ['edbright', 'bproton']) {
      const distDir = `.tmp/${runId}-${theme}`;
      const output = safePath(repository, join(appRoot, distDir));
      if (existsSync(output)) throw new Error('Existing build output refused');
      const buildEnv = { ...env, LMS_NEXT_DIST_DIR: distDir };
      if (theme === 'bproton') buildEnv.IDAMBOX_LMS_THEME = theme;
      await launch(next, ['build'], buildEnv, join(run, `${theme}-build.log`)).completion;
      if (workingTreeDigest() !== provenance.workingTreeDigest) throw new Error('Working tree changed during build');
      const manifestPath = safePath(repository, join(run, `${theme}-build.json`));
      const manifest = { theme, ...provenance, output, outputDigest: outputDigest(repository, output), environmentNames: Object.keys(buildEnv).filter((key) => buildEnv[key] !== undefined).sort(),
        command: ['next', 'build'], node: process.version, workers: { browser: 1, build: 'framework default' }, browserExecutableDigest: hash(readFileSync(executable)) };
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });
      builds.push({ theme, distDir, output, manifestPath });
    }
    for (const { theme, distDir, output, manifestPath } of builds) {
      requireManifest(repository, manifestPath, theme, output);
      for (const mutation of ['original', 'changed']) {
        const port = await freePort();
        const baseURL = `http://127.0.0.1:${port}`;
        const serverEnv = { ...env, LMS_NEXT_DIST_DIR: distDir, LMS_AUTH_OIDC_ENABLED: 'true',
          LMS_AUTH_URL: 'https://localhost:3001', LMS_AUTH_KEYCLOAK_ID: 'idambox-lms', LMS_AUTH_KEYCLOAK_ISSUER: 'https://localhost:3901/realm',
          // Ephemeral in-memory configuration only; no handoff or identity request is performed.
          LMS_AUTH_SECRET: randomBytes(48).toString('base64url'), LMS_AUTH_KEYCLOAK_SECRET: randomBytes(32).toString('base64url') };
        if (mutation === 'changed') serverEnv.IDAMBOX_LMS_THEME = theme === 'edbright' ? 'bproton' : 'edbright';
        else if (theme === 'bproton') serverEnv.IDAMBOX_LMS_THEME = theme;
        const server = launch(next, ['start', '--hostname', '127.0.0.1', '--port', String(port)], serverEnv, join(run, `${theme}-${mutation}-server.log`));
        try {
          await ready(baseURL, server, theme);
          const evidence = directory(join(run, `${theme}-${mutation}`));
          const profile = directory(join(evidence, 'profiles'));
          const result = directory(join(evidence, 'results'));
          const config = safePath(repository, join(evidence, 'playwright.cjs'));
          const json = safePath(repository, join(evidence, 'report.json'));
          writeFileSync(config, `const {defineConfig}=require(${JSON.stringify(require.resolve('@playwright/test'))});
module.exports=defineConfig({testDir:${JSON.stringify(join(appRoot, 'e2e'))},testMatch:'themes.spec.ts',workers:1,retries:0,outputDir:${JSON.stringify(result)},reporter:[['list'],['json',{outputFile:${JSON.stringify(json)}}]],use:{baseURL:${JSON.stringify(baseURL)},locale:'en-AU',timezoneId:'Australia/Melbourne',reducedMotion:'reduce',deviceScaleFactor:1,serviceWorkers:'block',launchOptions:{executablePath:${JSON.stringify(executable)},args:['--disable-background-networking','--disable-component-update','--disable-default-apps','--disable-sync','--no-first-run','--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=localhost;127.0.0.1;[::1]','--disable-gpu','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] }},projects:[{name:'desktop',use:{viewport:{width:1440,height:900}}},{name:'mobile',use:{viewport:{width:375,height:812}}}]});`, { flag: 'wx', mode: 0o600 });
          const testEnv = { ...env, TMPDIR: profile, TMP: profile, TEMP: profile, LMS_THEME_PROOF: '1', LMS_THEME_EXPECTED: theme, LMS_THEME_MUTATION: mutation };
          await launch(playwright, ['test', '--config', config], testEnv, join(evidence, 'browser.log')).completion;
          const stats = requireBrowserReport(repository, json);
          proofs.push({ theme, mutation, port, report: json, stats, environmentNames: Object.keys(serverEnv).filter((name) => serverEnv[name] !== undefined).sort(), commands: [['next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], ['playwright', 'test', '--config', config]] });
          outputDigest(repository, evidence); // Validate every produced output/profile path, including descendants.
        } finally { await stop(server); }
      }
    }
    outputDigest(repository, run); // Includes every temporary/cache/profile artifact still present.
    if (workingTreeDigest() !== provenance.workingTreeDigest) throw new Error('Working tree changed during proof');
    for (const build of builds) requireManifest(repository, build.manifestPath, build.theme, build.output);
    writeFileSync(safePath(repository, join(run, 'run.json')), JSON.stringify({ ...provenance, builds, proofs, pending: pendingCells, status: 'sign-in proof complete; dependent cells pending' }, null, 2), { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ evidence: relative(repository, run), pending: pendingCells }));
  } finally {
    idle?.kill();
    if (nextEnv !== undefined) writeFileSync(nextEnvPath, nextEnv);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
