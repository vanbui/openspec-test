// Fails on a high or critical advisory that scripts/audit-accepted.json doesn't name, and on
// an entry there that the tree no longer needs. Run it with `node scripts/check-audit.mjs`.
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const BLOCKING = new Set(['high', 'critical']);
const ADVISORY = /^GHSA(-[23456789cfghjmpqrvwx]{4}){3}$/;

/** Compares a `pnpm audit --json` report with the accepted entries. */
export function compareAudit(report, accepted) {
  if (!report || typeof report.advisories !== 'object' || report.advisories === null) {
    throw new Error('pnpm audit returned no advisory list');
  }
  const ids = new Set();
  for (const { id, package: name, reason } of accepted) {
    if (!ADVISORY.test(id ?? '') || !name || !reason?.trim()) throw new Error(`Accepted entry ${id} needs an advisory id, a package and a reason`);
    if (ids.has(id)) throw new Error(`${id} is accepted twice`);
    ids.add(id);
  }
  const found = new Map();
  for (const advisory of Object.values(report.advisories)) {
    if (!BLOCKING.has(advisory.severity)) continue;
    // An advisory without an id can't be accepted, so it always blocks.
    found.set(advisory.github_advisory_id ?? `${advisory.module_name}: no advisory id`, advisory);
  }
  const matches = ({ id, package: name }) => found.get(id)?.module_name === name;
  const covered = new Set(accepted.filter(matches).map(({ id }) => id));
  return {
    unaccepted: [...found].filter(([id]) => !covered.has(id))
      .map(([id, { severity, module_name: name, title }]) => `${severity} ${name} ${id}: ${title}`).sort(),
    stale: accepted.filter((entry) => !matches(entry)).map(({ id, package: name }) => `${name} ${id}`).sort(),
  };
}

/** `pnpm audit` exits 1 when it finds anything, so the report is read either way. */
function runAudit(cwd) {
  return new Promise((resolve, reject) => {
    execFile('pnpm', ['audit', '--json'], { cwd, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      try { resolve(JSON.parse(stdout)); } catch { reject(new Error(`pnpm audit gave no report: ${stderr || error?.message}`)); }
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const accepted = JSON.parse(await readFile(new URL('audit-accepted.json', import.meta.url), 'utf8'));
  const { unaccepted, stale } = compareAudit(await runAudit(root), accepted);
  for (const line of unaccepted) console.error(`Not accepted: ${line}`);
  for (const line of stale) console.error(`No longer needed in scripts/audit-accepted.json: ${line}`);
  if (unaccepted.length || stale.length) process.exitCode = 1;
  else console.log(`No high or critical advisory beyond the ${accepted.length} accepted.`);
}
