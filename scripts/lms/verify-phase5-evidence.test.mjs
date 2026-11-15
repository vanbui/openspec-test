import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MANIFEST, PHASE, PLAN_IDS, batchDigest, canonical } from './verify-phase5-contract-batch.mjs';
import { ALLOWED_FAILURES, E2E_FLOORS, EVIDENCE, commandDigest, parseEvidence, playwrightCounts, requiredCommands, verifyEvidence } from './verify-phase5-evidence.mjs';

const manifestOf = value => '```json\n' + JSON.stringify(value) + '\n```';
const sha = value => createHash('sha256').update(value).digest('hex');
const batch = { status: 'APPROVED', baselineHead: 'a'.repeat(40), records: { r: '1'.repeat(64) }, controlDigests: { c: '2'.repeat(64) }, planDigests: { '05-01': '3'.repeat(64) },
  progress: [{ sequence: 1 }], integrations: [{ number: 1 }] };
const revisions = PLAN_IDS.map((_, index) => (index + 1).toString(16).padStart(2, '0').repeat(20));
const order = [batch.baselineHead, ...revisions];
const treeOf = revision => revision.split('').reverse().join('');
const playwright = ({ passed, skipped = 0, failed = 0 }) => [failed && `  ${failed} failed`, skipped && `  ${skipped} skipped`, `  ${passed} passed (1.0m)`].filter(Boolean).join('\n');
const FINAL_PLAN = PLAN_IDS.at(-1);

function fixture() {
  const files = new Map([
    [MANIFEST, '# m\n\n```json\n' + JSON.stringify(batch) + '\n```\n'],
    ['apps/lms/e2e/accessibility.spec.ts', "const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];"],
    ['packages/design-tokens/fixtures/theme.spec.ts', 'test("pairs", () => {});'],
    ['apps/lms/.tmp/gate/logs/rerun.log', playwright({ passed: 2 })],
    ['apps/lms/.tmp/gate/status-after.txt', ''],
  ]);
  const plans = {};
  PLAN_IDS.forEach((plan, index) => {
    const commands = requiredCommands(plan).map(id => ({ id, command: `pnpm run ${id}`, outcome: 'pass', result: 'PASS' }));
    const summary = `${PHASE}/${plan}-SUMMARY.md`;
    files.set(summary, commands.map(entry => `| \`${entry.command}\` | PASS |`).join('\n'));
    // The completion gate carries a log for every command; E2E logs carry Playwright counts at their floors.
    if (plan === FINAL_PLAN) for (const command of commands) {
      const log = `apps/lms/.tmp/gate/logs/${command.id}.log`;
      files.set(log, E2E_FLOORS[command.id] ? playwright(E2E_FLOORS[command.id]) : `${command.id} ok`);
      Object.assign(command, { log, logSha256: sha(files.get(log)), ...(E2E_FLOORS[command.id] ? { counts: playwrightCounts(files.get(log)) } : {}) });
    }
    plans[plan] = { runBy: 'orchestrator', revision: revisions[index], tree: treeOf(revisions[index]), host: { os: 'test', node: 'v24', pnpm: '11', unitWorkers: 6 }, summary, summarySha256: sha(files.get(summary)), commands };
  });
  const state = { batchVerifies: true };
  const io = {
    read: path => { if (!files.has(path)) throw new Error(`ENOENT ${path}`); return Buffer.from(files.get(path)); },
    exists: path => files.has(path),
    contained: path => !path.startsWith('..') && !path.includes('link'),
    isAncestor: revision => revisions.includes(revision),
    isAncestorOf: (ancestor, revision) => order.includes(ancestor) && order.includes(revision) && order.indexOf(ancestor) <= order.indexOf(revision),
    tree: revision => treeOf(revision),
    verifyBatch: () => state.batchVerifies,
  };
  const evidence = { phase: '05-apps-lms-shell', batchDigest: batchDigest(batch), plans, blockers: [],
    approved: { records: batch.records, controlDigests: batch.controlDigests, planDigests: batch.planDigests },
    progress: { observations: 1, integrations: 1, sha256: sha(canonical(batch.progress)) } };
  evidence.plans[FINAL_PLAN].workingTree = { log: 'apps/lms/.tmp/gate/status-after.txt', logSha256: sha('') };
  const command = (plan, id) => evidence.plans[plan].commands.find(entry => entry.id === id);
  // Applies a change to one command, then binds an attributed, dated ruling to the changed record.
  const rule = (plan, id, patch, ruling = {}) => {
    const entry = Object.assign(command(plan, id), patch);
    evidence.plans[plan].rulings = { ...evidence.plans[plan].rulings,
      [id]: { operator: 'Review Operator', date: '2026-11-11', reason: 'Operator ruling recorded in STATE for this command.', commandSha256: commandDigest(entry), ...ruling } };
  };
  return { evidence, io, files, state, command, rule };
}

test('complete per-plan orchestrator gates are accepted', () => {
  const { evidence, io } = fixture();
  assert.deepEqual(verifyEvidence(evidence, io), { accepted: true, blockers: [] });
});

test('every plan needs the core gate; performance for shared backend plans; LMS checks from 05-02', () => {
  assert.ok(requiredCommands('05-01').every(id => !id.startsWith('lms-')));
  assert.ok(requiredCommands('05-04').includes('csrm-performance'));
  assert.ok(requiredCommands('05-07').includes('csrm-performance'));
  assert.ok(!requiredCommands('05-05').includes('csrm-performance'));
  assert.ok(requiredCommands('05-02').includes('lms-e2e'));
  assert.ok(requiredCommands('05-07').includes('lms-theme-builds'));
});

test('Playwright counts come from the closing summary lines', () => {
  assert.deepEqual(playwrightCounts('  ok 1 x\n  10 failed\n  40 skipped\n  2 did not run\n  285 passed (1.4h)'), { passed: 285, failed: 10, skipped: 40, flaky: 0, didNotRun: 2 });
});

const refusals = [
  ['a missing plan gate', ({ evidence }) => { delete evidence.plans['05-03']; }, /Missing standing gate for 05-03/],
  ['a missing gate command', ({ evidence }) => { evidence.plans['05-05'].commands = evidence.plans['05-05'].commands.filter(entry => entry.id !== 'csrm-e2e'); }, /missing gate command csrm-e2e/],
  ['a stale batch digest', ({ evidence }) => { evidence.batchDigest = 'f'.repeat(64); }, /Stale batch digest/],
  ['an approved status the batch verifier refuses', ({ state }) => { state.batchVerifies = false; }, /Approved batch does not verify/],
  ['an unknown or foreign revision', ({ evidence }) => { evidence.plans['05-02'].revision = 'e'.repeat(40); }, /stale or unknown gate revision/],
  ['a gate older than the baseline', ({ evidence, io }) => { const old = '0'.repeat(40); io.isAncestor = () => true; io.tree = () => treeOf(old); evidence.plans['05-01'].revision = old; evidence.plans['05-01'].tree = treeOf(old); }, /precedes the baseline or an earlier plan/],
  ['a completion gate before an earlier plan', ({ evidence }) => { const swap = evidence.plans['05-07']; [swap.revision, evidence.plans['05-06'].revision] = [evidence.plans['05-06'].revision, swap.revision]; swap.tree = treeOf(swap.revision); evidence.plans['05-06'].tree = treeOf(evidence.plans['05-06'].revision); }, /precedes the baseline or an earlier plan/],
  ['one gate revision borrowed by two plans', ({ evidence }) => { evidence.plans['05-03'].revision = evidence.plans['05-02'].revision; }, /borrowed from another plan/],
  ['borrowed Phase 3/4 evidence', ({ evidence }) => { evidence.plans['05-04'].summary = '.planning/workstreams/lms/phases/04-lms-endpoints/04-17-SUMMARY.md'; }, /its own Phase 5 summary/],
  ['an edited summary', ({ evidence, files }) => { files.set(evidence.plans['05-06'].summary, 'rewritten'); }, /summary changed/],
  ['a missing host record', ({ evidence }) => { delete evidence.plans['05-07'].host.node; }, /host, toolchain and workers/],
  ['prepared tests presented as results', ({ evidence }) => { evidence.plans['05-07'].runBy = 'executor'; }, /prepared or executor-reported/],
  ['a command the summary never recorded', ({ evidence }) => { evidence.plans['05-02'].commands[0].command = 'pnpm invented'; }, /not recorded in/],
  ['a substring that is not a whole summary row', ({ evidence }) => { evidence.plans['05-02'].commands[0].command = 'pnpm run'; }, /not recorded in/],
  ['a command too short to identify', ({ evidence }) => { evidence.plans['05-02'].commands[0].command = 'pnpm'; }, /too short/],
  ['a completion-gate command without a log', ({ evidence }) => { delete evidence.plans['05-07'].commands[0].log; }, /needs a log for every command/],
  ['an out-of-repository log path', ({ evidence }) => { Object.assign(evidence.plans['05-07'].commands[0], { log: '../outside.log', logSha256: 'a'.repeat(64) }); }, /Out-of-repository|Unsafe repository path/],
  ['an absolute log path', ({ evidence }) => { Object.assign(evidence.plans['05-07'].commands[0], { log: '/tmp/backend.log', logSha256: 'a'.repeat(64) }); }, /Out-of-repository/],
  ['a log whose bytes changed', ({ evidence }) => { evidence.plans['05-07'].commands[0].logSha256 = 'b'.repeat(64); }, /log digest mismatch/],
  ['recorded E2E counts that differ from the log', ({ command }) => { command('05-07', 'lms-e2e-oidc').counts.passed += 1; }, /recorded counts differ/],
  ['an E2E run below its pass floor', ({ command, files }) => { const entry = command('05-07', 'lms-e2e-oidc'); files.set(entry.log, playwright({ passed: 2, skipped: 150 })); entry.logSha256 = sha(files.get(entry.log)); entry.counts = playwrightCounts(files.get(entry.log)); }, /fewer passes or more skips/],
  ['a self-skipped E2E run', ({ command, files }) => { const entry = command('05-07', 'lms-e2e-shell'); files.set(entry.log, playwright({ passed: 63, skipped: 64 })); entry.logSha256 = sha(files.get(entry.log)); entry.counts = playwrightCounts(files.get(entry.log)); }, /fewer passes or more skips/],
  ['a pass whose log has failures', ({ command, files }) => { const entry = command('05-07', 'lms-e2e-oidc'); files.set(entry.log, playwright({ passed: 90, skipped: 150, failed: 1 })); entry.logSha256 = sha(files.get(entry.log)); entry.counts = playwrightCounts(files.get(entry.log)); }, /a pass with failures/],
  ['more CSRM failures than the allow-list', ({ command, files }) => { const entry = command('05-07', 'csrm-e2e'); files.set(entry.log, playwright({ passed: 285, skipped: 40, failed: 11 })); Object.assign(entry, { outcome: 'allowed-fail', allowList: ALLOWED_FAILURES['csrm-e2e'], logSha256: sha(files.get(entry.log)), counts: playwrightCounts(files.get(entry.log)) }); }, /more failures than the allow-list/],
  ['a failure without an approved allow-list', ({ command }) => { Object.assign(command('05-03', 'csrm-unit'), { outcome: 'allowed-fail', allowList: 'mine' }); }, /without an approved allow-list/],
  ['a closure without a ruling', ({ command }) => { Object.assign(command('05-06', 'backend'), { outcome: 'fail', closedBy: '05-07' }); }, /ruling missing/],
  ['a ruling bound to another command record', ({ rule, command }) => { rule('05-06', 'backend', { outcome: 'fail', closedBy: '05-07' }); command('05-06', 'backend').result = 'edited after the ruling'; }, /not bound to this command/],
  ['an unattributed ruling', ({ rule }) => { rule('05-06', 'backend', { outcome: 'fail', closedBy: '05-07' }, { operator: 'automatic' }); }, /unattributed/],
  ['an undated ruling', ({ rule }) => { rule('05-06', 'backend', { outcome: 'fail', closedBy: '05-07' }, { date: '2026-02-30' }); }, /unattributed/],
  ['a ruling without a reason', ({ rule }) => { rule('05-06', 'backend', { outcome: 'fail', closedBy: '05-07' }, { reason: 'ok' }); }, /unattributed/],
  ['a ruling with no closure or acceptance', ({ rule }) => { rule('05-06', 'backend', {}); }, /a ruling without a closure or acceptance/],
  ['a closure by an earlier plan', ({ rule }) => { rule('05-06', 'backend', { outcome: 'fail', closedBy: '05-05' }); }, /closure needs a later plan/],
  ['a closure of a passing command', ({ rule }) => { rule('05-04', 'lms-e2e', { closedBy: '05-05' }); }, /only a failed or blocked command is closed/],
  ['an acceptance of a passing command', ({ rule }) => { rule('05-07', 'lms-unit', { accepted: 'operator-ruling' }); }, /only a failed or blocked command is accepted/],
  ['an unknown acceptance', ({ rule }) => { rule('05-07', 'lms-unit', { outcome: 'fail', accepted: 'self' }); }, /acceptance needs a recorded operator ruling/],
  ['a hidden axe rule', ({ files }) => { files.set('apps/lms/e2e/accessibility.spec.ts', "new AxeBuilder({ page }).withTags(['wcag22aa']).disableRules(['color-contrast'])"); }, /hides or narrows axe rules/],
  ['axe options that narrow the rules', ({ files }) => { files.set('apps/lms/e2e/accessibility.spec.ts', "new AxeBuilder({ page }).withTags(['wcag22aa']).options({ runOnly: ['region'] })"); }, /hides or narrows axe rules/],
  ['a focused accessibility test', ({ files }) => { files.set('apps/lms/e2e/accessibility.spec.ts', "test.only('x', () => {}); const tags = ['wcag22aa'];"); }, /hides or narrows axe rules/],
  ['a non-empty contrast expected-failure list', ({ files }) => { files.set('packages/design-tokens/fixtures/theme.spec.ts', 'const expectedFailures = ["primary"];'); }, /expected-failure list/],
  ['a skipped contrast check', ({ files }) => { files.set('packages/design-tokens/fixtures/theme.spec.ts', 'test.skip("pairs", () => {});'); }, /expected-failure list/],
  ['a stale approved digest', ({ evidence }) => { evidence.approved.controlDigests = {}; }, /Stale approved record/],
  ['unbound progress observations', ({ evidence }) => { evidence.progress.observations = 2; }, /recorded progress observations/],
  ['a later observation outside Task 3', ({ files }) => { files.set(MANIFEST, manifestOf({ ...batch, progress: [...batch.progress, { files: { 'apps/lms/src/x.ts': {} } }] })); }, /recorded progress observations/],
  ['two later observations', ({ files }) => { files.set(MANIFEST, manifestOf({ ...batch, progress: [...batch.progress, { files: { [EVIDENCE]: {} } }, { files: { [EVIDENCE]: {} } }] })); }, /recorded progress observations/],
  ['a missing integration count', ({ evidence }) => { evidence.progress.integrations = 0; }, /recorded progress observations/],
  ['a stale gate tree', ({ evidence }) => { evidence.plans['05-04'].tree = 'f'.repeat(40); }, /stale gate tree/],
  ['a missing double capture', ({ evidence }) => { evidence.plans['05-05'].commands = evidence.plans['05-05'].commands.filter(entry => entry.id !== 'csrm-visual-double-capture'); }, /missing gate command csrm-visual-double-capture/],
  ['a logged gate without its working-tree digest', ({ evidence }) => { delete evidence.plans['05-07'].workingTree; }, /working-tree digest required/],
  ['a changed working-tree record', ({ files }) => { files.set('apps/lms/.tmp/gate/status-after.txt', ' M x'); }, /working-tree digest mismatch/],
  ['a rerun-pass without a passing rerun', ({ evidence }) => { Object.assign(evidence.plans['05-07'].commands[0], { outcome: 'rerun-pass' }); }, /rerun-pass needs a passing rerun/],
  ['a failed rerun', ({ evidence }) => { Object.assign(evidence.plans['05-07'].commands[0], { outcome: 'rerun-pass', rerun: { command: 'pnpm rerun', outcome: 'fail' } }); }, /rerun must pass/],
  ['a rerun log whose bytes changed', ({ evidence }) => { Object.assign(evidence.plans['05-07'].commands[0], { outcome: 'rerun-pass', rerun: { command: 'pnpm rerun', outcome: 'pass', log: 'apps/lms/.tmp/gate/logs/rerun.log', logSha256: 'c'.repeat(64) } }); }, /rerun: log digest mismatch/],
  ['a rerun log that does not pass', ({ command, files }) => { files.set('apps/lms/.tmp/gate/logs/rerun.log', playwright({ passed: 1, failed: 1 })); Object.assign(command('05-07', 'lms-e2e-oidc-bproton'), { outcome: 'rerun-pass', rerun: { command: 'pnpm rerun', outcome: 'pass', log: 'apps/lms/.tmp/gate/logs/rerun.log', logSha256: sha(files.get('apps/lms/.tmp/gate/logs/rerun.log')) } }); }, /rerun log does not pass/],
  ['a pending batch', ({ files }) => { files.set(MANIFEST, '```json\n' + JSON.stringify({ ...batch, status: 'PENDING' }) + '\n```'); }, /Batch approval pending/],
];
for (const [name, mutate, message] of refusals) {
  test(`refuses ${name}`, () => {
    const context = fixture();
    mutate(context);
    assert.throws(() => verifyEvidence(context.evidence, context.io), message);
  });
}

test('a failed or BLOCKED command keeps the record but refuses acceptance', () => {
  const { evidence, io, command } = fixture();
  Object.assign(command('05-06', 'lms-e2e'), { outcome: 'blocked', result: 'browser missing' });
  const result = verifyEvidence(evidence, io);
  assert.equal(result.accepted, false);
  assert.match(result.blockers[0], /05-06\/lms-e2e: BLOCKED/);
});

test('a recorded phase blocker refuses acceptance', () => {
  const { evidence, io } = fixture();
  evidence.blockers = ['P5-21 host decision pending'];
  assert.equal(verifyEvidence(evidence, io).accepted, false);
});

test('an allow-listed CSRM E2E failure with its rerun, and per-command ruled closures and acceptance, are accepted', () => {
  const { evidence, io, files, command, rule } = fixture();
  const csrm = command('05-07', 'csrm-e2e');
  files.set(csrm.log, playwright({ passed: 285, skipped: 40, failed: 10 }));
  Object.assign(csrm, { outcome: 'allowed-fail', allowList: ALLOWED_FAILURES['csrm-e2e'], logSha256: sha(files.get(csrm.log)), counts: playwrightCounts(files.get(csrm.log)),
    rerun: { command: 'pnpm rerun one', outcome: 'pass', result: '2/2', log: 'apps/lms/.tmp/gate/logs/rerun.log', logSha256: sha(files.get('apps/lms/.tmp/gate/logs/rerun.log')) } });
  Object.assign(command('05-02', 'csrm-e2e'), { outcome: 'allowed-fail', allowList: ALLOWED_FAILURES['csrm-e2e'] });
  rule('05-06', 'backend', { outcome: 'fail', closedBy: '05-07' });
  rule('05-04', 'lms-build', { outcome: 'blocked', closedBy: '05-05' });
  rule('05-07', 'lms-unit', { outcome: 'fail', accepted: 'operator-ruling' });
  assert.deepEqual(verifyEvidence(evidence, io), { accepted: true, blockers: [] });
});

test('a rerun recorded inside its parent summary row is accepted without a log', () => {
  const { evidence, io, files, command } = fixture();
  const entry = Object.assign(command('05-04', 'csrm-e2e'), { outcome: 'allowed-fail', allowList: ALLOWED_FAILURES['csrm-e2e'], rerun: { command: '--repeat-each=2 alone', outcome: 'pass', result: '2/2' } });
  const summary = evidence.plans['05-04'].summary;
  files.set(summary, files.get(summary).replace(`| \`${entry.command}\` | PASS |`, `| \`${entry.command}\` | 9 allow-listed; rerun --repeat-each=2 alone: 2/2 |`));
  evidence.plans['05-04'].summarySha256 = sha(files.get(summary));
  assert.deepEqual(verifyEvidence(evidence, io), { accepted: true, blockers: [] });
});

test('the observation recording the evidence may follow it', () => {
  const { evidence, io, files } = fixture();
  files.set(MANIFEST, manifestOf({ ...batch, progress: [...batch.progress, { files: { [EVIDENCE]: {}, 'scripts/lms/verify-phase5-evidence.mjs': {} } }] }));
  assert.deepEqual(verifyEvidence(evidence, io), { accepted: true, blockers: [] });
});

test('a rerun-pass with a passing logged rerun is accepted', () => {
  const { evidence, io, files, command } = fixture();
  Object.assign(command('05-07', 'lms-e2e-oidc-bproton'), { outcome: 'rerun-pass',
    rerun: { command: 'pnpm rerun', outcome: 'pass', log: 'apps/lms/.tmp/gate/logs/rerun.log', logSha256: sha(files.get('apps/lms/.tmp/gate/logs/rerun.log')) } });
  assert.deepEqual(verifyEvidence(evidence, io), { accepted: true, blockers: [] });
});

test('evidence needs exactly one JSON block', () => {
  assert.throws(() => parseEvidence('no block'), /exactly one evidence JSON block/);
  assert.deepEqual(parseEvidence('x\n```json\n{"a":1}\n```\n'), { a: 1 });
});

test('two allow-list overflows, each with its own passing rerun, are accepted; one rerun for two is not', () => {
  const { evidence, io, files, command } = fixture();
  const csrm = command('05-07', 'csrm-e2e');
  files.set(csrm.log, playwright({ passed: 284, skipped: 40, failed: 11 }));
  const rerun = name => ({ command: `pnpm rerun ${name}`, outcome: 'pass', result: '2/2', log: 'apps/lms/.tmp/gate/logs/rerun.log', logSha256: sha(files.get('apps/lms/.tmp/gate/logs/rerun.log')) });
  Object.assign(csrm, { outcome: 'allowed-fail', allowList: ALLOWED_FAILURES['csrm-e2e'], logSha256: sha(files.get(csrm.log)), counts: playwrightCounts(files.get(csrm.log)),
    reruns: [rerun('one'), rerun('two')] });
  assert.deepEqual(verifyEvidence(evidence, io), { accepted: true, blockers: [] });
  csrm.reruns = [rerun('one')];
  assert.throws(() => verifyEvidence(evidence, io), /fewer passes|more failures than the allow-list/);
  csrm.rerun = rerun('three');
  assert.throws(() => verifyEvidence(evidence, io), /rerun and reruns are exclusive/);
  delete csrm.rerun; csrm.reruns = [];
  assert.throws(() => verifyEvidence(evidence, io), /non-empty list/);
});
