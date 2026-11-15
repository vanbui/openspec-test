#!/usr/bin/env node
// Fail-closed Phase 5 evidence check (05-07 Task 3, P5-20/P5-21). Reads the single JSON block in
// 05-EVIDENCE.md and refuses acceptance unless every plan carries its own orchestrator-run standing
// gate, bound to the approved batch, the plan's summary bytes and repository-contained logs.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MANIFEST, PHASE, PLAN_IDS, batchDigest, canonical, parseManifest, sha256, safePath, verify, repositoryIO as batchRepositoryIO } from './verify-phase5-contract-batch.mjs';

export const EVIDENCE = `${PHASE}/05-EVIDENCE.md`;
export const TASK3 = [EVIDENCE, 'scripts/lms/verify-phase5-evidence.mjs', 'scripts/lms/verify-phase5-evidence.test.mjs'];
const HEX = /^[a-f0-9]{64}$/, COMMIT = /^[a-f0-9]{40}$/;
const OUTCOMES = ['pass', 'allowed-fail', 'rerun-pass', 'fail', 'blocked'];
/** Every plan's gate (P5-20). */
export const CORE = ['backend', 'csrm-typecheck', 'csrm-unit', 'csrm-e2e', 'csrm-api'];
/** Plans changing shared backend code or the specification also need the performance spec. */
export const PERFORMANCE_PLANS = ['05-04', '05-07'];
/** Once apps/lms exists (05-02 on), its checks join the gate. */
export const LMS = ['lms-typecheck', 'lms-lint', 'lms-unit', 'lms-api', 'lms-build', 'lms-e2e'];
/** The completion sweep additionally proves both builds, auth/record isolation and the theme runner. */
export const FINAL = ['lms-build-bproton', 'lms-e2e-oidc', 'lms-e2e-oidc-bproton', 'lms-e2e-shell', 'lms-theme-builds', 'lms-stale-schema', 'batch-approved'];
/** Playwright floors per logged E2E command (WR-05): at least this many passed, at most this many skipped. */
export const E2E_FLOORS = {
  'csrm-e2e': { passed: 285, skipped: 40 }, 'csrm-performance': { passed: 12, skipped: 0 }, 'lms-e2e': { passed: 4, skipped: 242 },
  'lms-e2e-oidc': { passed: 90, skipped: 154 }, 'lms-e2e-oidc-bproton': { passed: 89, skipped: 154 }, 'lms-e2e-shell': { passed: 63, skipped: 1 },
};
/** The allow-listed CSRM failures (decision 9). */
export const ALLOWED_FAILURE_COUNT = { 'csrm-e2e': 9 };
export const ALLOWED_FAILURES = { 'csrm-e2e': 'CSRM decision-9 allow-list (17.1-04 summary): exactly nine named failures until 17.1-18' };

function need(ok, message) { if (!ok) throw new Error(message); }
const attributed = value => typeof value === 'string' && value.trim().length > 0 && !/pending|unknown|placeholder|synthetic|automatic|system|unattended/i.test(value);
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value).toISOString().slice(0, 10) === value;

/** Playwright's closing counts in a list-reporter log. */
export function playwrightCounts(log) {
  const text = log.replace(/\x1b\[[0-9;]*m/g, '');
  const count = label => Number(text.match(new RegExp('^\\s+(\\d+) ' + label + '\\b', 'm'))?.[1] ?? 0);
  return { passed: count('passed'), failed: count('failed'), skipped: count('skipped'), flaky: count('flaky'), didNotRun: count('did not run') };
}

/** A ruling binds one command's exact record to an attributed, dated operator decision (WR-04). */
export function commandDigest(command) { return sha256(canonical(command)); }

/** A summary table row whose first cell is exactly this command, with or without code quotes. */
function summaryRow(text, command) {
  return text.split('\n').find(line => line.startsWith('| `' + command + '` |') || line.startsWith('| ' + command + ' |'));
}

export function requiredCommands(plan) {
  const ids = [...CORE];
  if (PERFORMANCE_PLANS.includes(plan)) ids.push('csrm-performance');
  if (plan !== '05-01') ids.push(...LMS);
  // 05-05 changes the shared tokens: the CSRM matrix is captured twice and compared with the frozen one.
  if (plan === '05-05') ids.push('csrm-visual-double-capture');
  if (plan === '05-07') ids.push(...FINAL);
  return ids;
}

export function parseEvidence(text) {
  const blocks = [...text.matchAll(/```json\n([\s\S]*?)\n```/g)];
  need(blocks.length === 1, 'Expected exactly one evidence JSON block');
  try { return JSON.parse(blocks[0][1]); } catch { throw new Error('Invalid evidence JSON'); }
}

/** Repository-contained, non-symlinked artifact path. */
function containedPath(io, path) {
  need(typeof path === 'string' && !isAbsolute(path) && !path.includes('\\'), `Out-of-repository artifact path: ${path}`);
  safePath(path);
  need(io.contained(path), `Out-of-repository artifact path: ${path}`);
}

/**
 * Returns { accepted, blockers }. Structural defects throw; honest BLOCKED or failing proof is
 * reported as a blocker so the record stays truthful while acceptance is refused.
 */
export function verifyEvidence(evidence, io) {
  const batch = parseManifest(io.read(MANIFEST).toString());
  need(batch.status === 'APPROVED', 'Batch approval pending');
  // The approval itself is re-verified, not just its status string (WR-06).
  need(io.verifyBatch() === true, 'Approved batch does not verify');
  need(evidence.batchDigest === batchDigest(batch), 'Stale batch digest');
  need(evidence.phase === '05-apps-lms-shell', 'Evidence for another phase');
  need(evidence.plans && typeof evidence.plans === 'object', 'Missing plan gates');
  // The approved record, control and plan digests, and the exact allowed mutations (observations and integrations).
  need(canonical(evidence.approved) === canonical({ records: batch.records, controlDigests: batch.controlDigests, planDigests: batch.planDigests }), 'Stale approved record, control or plan digests');
  // The observation that records this evidence comes after it, so it alone may follow, and it may touch only Task 3's files.
  const progress = batch.progress ?? [], bound = evidence.progress?.observations;
  need(Number.isInteger(bound) && (bound === progress.length || (bound === progress.length - 1
    && Object.keys(progress.at(-1).files ?? {}).every(path => TASK3.includes(path))))
    && evidence.progress?.sha256 === sha256(canonical(progress.slice(0, bound)))
    && evidence.progress?.integrations === (batch.integrations ?? []).length, 'Evidence does not bind the recorded progress observations');
  const blockers = [];
  const revisions = new Set();
  let previous = batch.baselineHead;
  for (const plan of PLAN_IDS) {
    const gate = evidence.plans[plan];
    need(gate, `Missing standing gate for ${plan}`);
    need(gate.runBy === 'orchestrator', `${plan}: prepared or executor-reported results are not gate evidence`);
    need(COMMIT.test(gate.revision ?? '') && io.isAncestor(gate.revision), `${plan}: stale or unknown gate revision`);
    // A gate certifies code at or after the approved baseline and after the previous plan's gate (CR-01).
    need(io.isAncestorOf(previous, gate.revision), `${plan}: gate precedes the baseline or an earlier plan's gate`);
    previous = gate.revision;
    need(!revisions.has(gate.revision), `${plan}: gate revision borrowed from another plan`);
    need(COMMIT.test(gate.tree ?? '') && io.tree(gate.revision) === gate.tree, `${plan}: stale gate tree`);
    revisions.add(gate.revision);
    need(typeof gate.host?.os === 'string' && typeof gate.host?.node === 'string' && typeof gate.host?.pnpm === 'string' && Number.isInteger(gate.host?.unitWorkers), `${plan}: host, toolchain and workers required`);
    const summary = `${PHASE}/${plan}-SUMMARY.md`;
    need(gate.summary === summary, `${plan}: evidence must come from its own Phase 5 summary`);
    need(HEX.test(gate.summarySha256 ?? '') && sha256(io.read(summary)) === gate.summarySha256, `${plan}: summary changed since the evidence was recorded`);
    const text = io.read(summary).toString();
    need(Array.isArray(gate.commands), `${plan}: commands required`);
    const ids = gate.commands.map(command => command.id);
    need(new Set(ids).size === ids.length, `${plan}: duplicate command record`);
    for (const id of requiredCommands(plan)) need(ids.includes(id), `${plan}: missing gate command ${id}`);
    let parentRow;
    const artifact = (entry, label) => {
      if (entry.log !== undefined) {
        containedPath(io, entry.log);
        need(io.exists(entry.log), `${label}: log missing`);
        need(HEX.test(entry.logSha256 ?? '') && sha256(io.read(entry.log)) === entry.logSha256, `${label}: log digest mismatch`);
        return true;
      }
      // Without a log, the summary must record the command as its own table row, or a rerun inside its parent's row (WR-03).
      need(entry.command.trim().length >= 8, `${label}: command too short to identify`);
      need(summaryRow(text, entry.command) !== undefined || (parentRow !== undefined && parentRow.includes(entry.command)), `${label}: command not recorded in ${summary}`);
      return false;
    };
    let logged = false;
    for (const command of gate.commands) {
      need(OUTCOMES.includes(command.outcome), `${plan}/${command.id}: unknown outcome`);
      need(typeof command.command === 'string' && command.command.length > 0 && typeof command.result === 'string' && command.result.length > 0, `${plan}/${command.id}: command and result required`);
      // Earlier hosts' logs are not in this checkout; the summary that recorded them is bound by digest instead.
      // A blocked command never ran, so the summary has no row for it.
      parentRow = undefined;
      if (command.outcome !== 'blocked') logged = artifact(command, `${plan}/${command.id}`) || logged;
      parentRow = summaryRow(text, command.command);
      if (plan === PLAN_IDS.at(-1)) need(command.log !== undefined, `${plan}/${command.id}: the completion gate needs a log for every command`);
      // One or more reruns (amendment 16): each passing rerun may explain one failure beyond an allow-list.
      need(command.rerun === undefined || command.reruns === undefined, `${plan}/${command.id}: rerun and reruns are exclusive`);
      need(command.reruns === undefined || (Array.isArray(command.reruns) && command.reruns.length > 0), `${plan}/${command.id}: reruns must be a non-empty list`);
      const reruns = command.reruns ?? (command.rerun !== undefined ? [command.rerun] : []);
      // Logged E2E counts must match the log and meet the command's floors (WR-05).
      if (command.log !== undefined && E2E_FLOORS[command.id]) {
        const counts = playwrightCounts(io.read(command.log).toString());
        need(canonical(command.counts) === canonical(counts), `${plan}/${command.id}: recorded counts differ from the log`);
        need(counts.passed + reruns.length >= E2E_FLOORS[command.id].passed && counts.skipped <= E2E_FLOORS[command.id].skipped, `${plan}/${command.id}: fewer passes or more skips than its floor`);
        if (command.outcome === 'pass') need(counts.failed === 0 && counts.flaky === 0, `${plan}/${command.id}: a pass with failures`);
        if (command.outcome === 'allowed-fail') need(counts.failed <= (ALLOWED_FAILURE_COUNT[command.id] ?? 0) + reruns.length, `${plan}/${command.id}: more failures than the allow-list`);
      }
      // A gate failure counts as passed only with a recorded passing rerun (a timing flake rerun alone, or a check rerun after an approved amendment).
      for (const entry of reruns) {
        need(typeof entry?.command === 'string' && entry.command.length > 0 && entry.outcome === 'pass', `${plan}/${command.id}: rerun must pass`);
        artifact(entry, `${plan}/${command.id} rerun`);
        if (entry.log !== undefined && E2E_FLOORS[command.id]) { const rerun = playwrightCounts(io.read(entry.log).toString()); need(rerun.failed === 0 && rerun.passed > 0, `${plan}/${command.id}: rerun log does not pass`); }
      }
      if (command.outcome === 'rerun-pass') need(reruns.length > 0 && reruns.every(entry => entry.outcome === 'pass'), `${plan}/${command.id}: a rerun-pass needs a passing rerun`);
      const ruling = gate.rulings?.[command.id];
      const ruled = () => need(ruling && attributed(ruling.operator) && isDate(ruling.date) && typeof ruling.reason === 'string' && ruling.reason.trim().length >= 20
        && ruling.commandSha256 === commandDigest(command), `${plan}/${command.id}: ruling missing, unattributed or not bound to this command`);
      // An operator ruling may close a plan's failed command with a later plan's passing run of it.
      if (command.closedBy !== undefined) {
        ruled();
        need(PLAN_IDS.indexOf(command.closedBy) > PLAN_IDS.indexOf(plan), `${plan}/${command.id}: closure needs a later plan`);
        const later = evidence.plans[command.closedBy]?.commands?.find(entry => entry.id === command.id);
        need(later?.outcome === 'pass', `${plan}/${command.id}: closing run did not pass`);
        need(command.outcome === 'fail' || command.outcome === 'blocked', `${plan}/${command.id}: only a failed or blocked command is closed`);
        continue;
      }
      // An operator ruling may accept a failure no later plan can rerun (for example a host limitation).
      if (command.accepted !== undefined) {
        need(command.accepted === 'operator-ruling', `${plan}/${command.id}: acceptance needs a recorded operator ruling`);
        ruled();
        need(command.outcome === 'fail' || command.outcome === 'blocked', `${plan}/${command.id}: only a failed or blocked command is accepted by ruling`);
        continue;
      }
      need(ruling === undefined, `${plan}/${command.id}: a ruling without a closure or acceptance`);
      if (command.outcome === 'allowed-fail') need(ALLOWED_FAILURES[command.id] && command.allowList === ALLOWED_FAILURES[command.id], `${plan}/${command.id}: failure without an approved allow-list`);
      if (command.outcome === 'fail' || command.outcome === 'blocked') blockers.push(`${plan}/${command.id}: ${command.outcome.toUpperCase()} — ${command.result}`);
    }
    // A gate captured with logs also binds the working tree it left.
    if (logged) {
      need(gate.workingTree && typeof gate.workingTree === 'object', `${plan}: working-tree digest required`);
      containedPath(io, gate.workingTree.log);
      need(io.exists(gate.workingTree.log) && HEX.test(gate.workingTree.logSha256 ?? '') && sha256(io.read(gate.workingTree.log)) === gate.workingTree.logSha256, `${plan}: working-tree digest mismatch`);
    }
  }
  // Acceptance proofs that a passing record could otherwise hide.
  const axe = io.read('apps/lms/e2e/accessibility.spec.ts').toString();
  need(!/disableRules|\.exclude\(|\.include\(|withRules\(|\.options\(|runOnly|\.only\(/.test(axe), 'Accessibility suite hides or narrows axe rules');
  need(/wcag22aa/.test(axe), 'Accessibility suite must audit WCAG 2.2 AA');
  const fixture = io.read('packages/design-tokens/fixtures/theme.spec.ts').toString();
  need(!/test\.fail\(|expectedFailures?|\.fixme\(|test\.skip\(|\.only\(/.test(fixture), 'Contrast fixture keeps an expected-failure list');
  for (const blocker of evidence.blockers ?? []) blockers.push(`recorded: ${blocker}`);
  return { accepted: blockers.length === 0, blockers };
}

export function repositoryIO(root) {
  const real = realpathSync(root);
  const git = args => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  return {
    read: path => readFileSync(join(root, path)),
    exists: path => existsSync(join(root, path)),
    contained: path => {
      const full = resolve(root, path);
      if (!full.startsWith(real) && !full.startsWith(resolve(root))) return false;
      let current = root;
      for (const part of path.split('/')) { current = join(current, part); if (existsSync(current) && lstatSync(current).isSymbolicLink()) return false; }
      return true;
    },
    isAncestorOf: (ancestor, revision) => { try { execFileSync('git', ['merge-base', '--is-ancestor', ancestor, revision], { cwd: root, stdio: 'ignore' }); return true; } catch { return false; } },
    isAncestor: revision => { try { execFileSync('git', ['merge-base', '--is-ancestor', revision, 'HEAD'], { cwd: root, stdio: 'ignore' }); return true; } catch { return false; } },
    head: () => git(['rev-parse', 'HEAD']),
    verifyBatch: () => { try { return /verified/.test(verify(parseManifest(readFileSync(join(root, MANIFEST)).toString()), batchRepositoryIO(root), 'approved').status); } catch { return false; } },
    tree: revision => { try { return git(['rev-parse', `${revision}^{tree}`]); } catch { return null; } },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel']).toString().trim();
  const io = repositoryIO(root);
  try {
    const result = verifyEvidence(parseEvidence(io.read(EVIDENCE).toString()), io);
    console.log(JSON.stringify(result, null, 2));
    if (!result.accepted) { console.error('Phase 5 acceptance blocked.'); process.exit(1); }
  } catch (error) {
    console.error(`Phase 5 evidence refused: ${error.message}`);
    process.exit(1);
  }
}
