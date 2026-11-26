#!/usr/bin/env node
/*
 * Phase 9 (09-08, P9-10): the full standing gate, run once against the final commit as the LMS v1.0 milestone's exit
 * evidence. Commands run one at a time from the repository root, each with its environment stated here, each with its
 * own log under apps/lms/.tmp/gate/phase9/ (git-ignored) and a row in summary.json (exit code, counts, log digest).
 *
 * The backend suite runs once with the disposable PostgreSQL gate up, so its `bothEngines` cases run on SQLite and
 * PostgreSQL. The gate's credentials are generated here for this run only, passed through the process environment to
 * docker compose and the tests, and never written to a file. `--list` prints the command ids and exits.
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(new URL('../..', import.meta.url).pathname);
const out = join(root, 'apps/lms/.tmp/gate/phase9');
const themes = ['edbright', 'bproton'];
const journey = { LMS_E2E_AUTH_MODE: 'oidc', LMS_E2E_JOURNEY_FIXTURE: '1' };
const enrol = { LMS_E2E_ENROL_FIXTURE: '1', LMS_API_BASE_URL: 'http://127.0.0.1:3905/api' };
const shell = { LMS_E2E_AUTH_MODE: 'development', LMS_E2E_SHELL_FIXTURE: '1', LMS_API_BASE_URL: 'http://127.0.0.1:3902/api' };
const real = { LMS_E2E_AUTH_MODE: 'oidc', LMS_E2E_REAL_BACKEND: '1' };
const packages = ['design-tokens', 'eslint-config', 'math-markdown', 'online-test-grading', 'strapi-client', 'web-auth'];

export const COMMANDS = [
  { id: 'backend', command: 'pnpm --dir apps/backend test', postgres: true },
  { id: 'csrm-typecheck', command: 'pnpm --dir apps/csrm typecheck' },
  { id: 'csrm-unit', command: 'pnpm --dir apps/csrm test' },
  { id: 'csrm-api', command: 'pnpm --dir apps/csrm api:check' },
  { id: 'csrm-e2e', command: 'pnpm --dir apps/csrm test:e2e' },
  { id: 'csrm-performance', command: 'pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts' },
  ...packages.map(name => ({ id: `pkg-${name}`, command: `pnpm --dir packages/${name} test` })),
  { id: 'lms-typecheck', command: 'pnpm --dir apps/lms typecheck' },
  { id: 'lms-lint', command: 'pnpm --dir apps/lms lint' },
  { id: 'lms-unit', command: 'pnpm --dir apps/lms test' },
  { id: 'lms-api', command: 'pnpm --dir apps/lms api:check' },
  { id: 'lms-build', command: 'pnpm --dir apps/lms build' },
  ...themes.flatMap(theme => [
    { id: `lms-e2e-default-${theme}`, command: 'pnpm --dir apps/lms test:e2e', env: { IDAMBOX_LMS_THEME: theme } },
    { id: `lms-e2e-journey-${theme}`, command: 'pnpm --dir apps/lms test:e2e', env: { ...journey, IDAMBOX_LMS_THEME: theme } },
    { id: `lms-e2e-enrol-${theme}`, command: 'pnpm --dir apps/lms exec playwright test e2e/enrol.spec.ts', env: { ...enrol, IDAMBOX_LMS_THEME: theme } },
    { id: `lms-e2e-shell-${theme}`, command: 'pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts', env: { ...shell, IDAMBOX_LMS_THEME: theme } },
  ]),
  { id: 'lms-e2e-real', command: 'pnpm --dir apps/lms test:e2e --grep-invert "performance budget"', env: real },
  { id: 'lms-performance', command: 'pnpm --dir apps/lms exec playwright test e2e/performance.spec.ts --project desktop', env: { ...real, LMS_E2E_PERFORMANCE: '1' } },
];

/** Closing counts from the three runners' own summary lines. */
export function counts(log) {
  const text = log.replace(/\x1b\[[0-9;]*m/g, '');
  const last = (pattern) => { const all = [...text.matchAll(pattern)]; return all.length ? Number(all.at(-1)[1]) : undefined; };
  return {
    passed: last(/^\s+(\d+) passed\b/gm) ?? last(/^ℹ pass (\d+)/gm) ?? last(/Tests\s+(\d+) passed/gm),
    failed: last(/^\s+(\d+) failed\b/gm) ?? last(/^ℹ fail (\d+)/gm) ?? last(/Tests\s+\d+ passed \|\s*(\d+) failed/gm) ?? 0,
    skipped: last(/^\s+(\d+) skipped\b/gm) ?? last(/^ℹ skipped (\d+)/gm) ?? 0,
  };
}

function compose(args, env) {
  return spawnSync('docker', ['compose', '-f', 'docker/docker-compose.yaml', '--profile', 'iam-pg-gate', ...args], { cwd: root, env, stdio: 'inherit' });
}

function main() {
  if (process.argv.includes('--list')) { for (const row of COMMANDS) console.log(row.id); return; }
  const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7).split(',');
  mkdirSync(out, { recursive: true });
  const nextEnv = join(root, 'apps/lms/next-env.d.ts'), saved = join(out, 'next-env.d.ts.saved');
  copyFileSync(nextEnv, saved);
  const pg = { IAM_PG_GATE_USER: `gate_${randomBytes(4).toString('hex')}`, IAM_PG_GATE_PASSWORD: randomBytes(18).toString('base64url'),
    IAM_PG_GATE_DB: 'iam_pg_gate', LMS_PG_GATE_DISPOSABLE_DATABASE: 'iam_pg_gate', LMS_PG_GATE_REQUIRED: 'true' };
  const rows = [];
  let pgUp = false;
  try {
    for (const row of COMMANDS.filter(entry => !only || only.includes(entry.id))) {
      const env = { ...process.env, ...(row.env ?? {}), ...(row.postgres ? pg : {}) };
      if (row.postgres && !pgUp) { compose(['up', '-d', '--wait', 'iam_pg_gate'], { ...process.env, ...pg }); pgUp = true; }
      const started = new Date();
      const result = spawnSync('/bin/zsh', ['-c', row.command], { cwd: root, env, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 });
      const log = `${result.stdout ?? ''}${result.stderr ?? ''}`;
      const file = join(out, `${row.id}.log`);
      writeFileSync(file, log);
      copyFileSync(saved, nextEnv);
      const summary = { id: row.id, command: row.command, env: row.env ?? {}, postgres: Boolean(row.postgres), exit: result.status,
        startedAt: started.toISOString(), seconds: Math.round((Date.now() - started.getTime()) / 1000), ...counts(log),
        logSha256: createHash('sha256').update(log).digest('hex') };
      rows.push(summary);
      writeFileSync(join(out, 'summary.json'), `${JSON.stringify(rows, null, 2)}\n`);
      console.log(`${row.id} exit=${result.status} passed=${summary.passed} failed=${summary.failed} skipped=${summary.skipped} ${summary.seconds}s`);
    }
  } finally {
    if (pgUp) compose(['rm', '-sf', 'iam_pg_gate'], { ...process.env, ...pg });
    copyFileSync(saved, nextEnv);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
