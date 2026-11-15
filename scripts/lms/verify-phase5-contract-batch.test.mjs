import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, mkdirSync, mkdtempSync, symlinkSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHASE, MANIFEST, RECORDS, CONTROLS, PLANS, PLAN_IDS, REFERENCES, NO_CHANGE, VERIFICATION_ARTEFACTS, historyKept,
  sha256, canonical, parseManifest, planContract, batchDigest, pendingApproval, verify, safePath, repositoryIO, BOOKKEEPING } from './verify-phase5-contract-batch.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const revision = 'a'.repeat(40), tree = 'b'.repeat(40);
const jsonBlock = value => `\n\x60\x60\x60json\n${JSON.stringify(value)}\n\x60\x60\x60\n`;
const hash = bytes => bytes === null ? null : sha256(bytes);
function fixture() {
  const files = new Map(), baseline = new Map();
  const batch = { version: 1, batch: 'lms-phase5-05-01', baselineHead: revision, baselineTree: tree,
    initialWorkingTree: {}, records: {}, controlDigests: {}, referenceDigests: {}, planDigests: {}, coverage: {}, baselineFiles: {},
    operationCoverage: { operationId: 'getLmsMeMembership' }, tokenProposal: { knownConflicts: [] },
    status: 'PENDING', reviewedRevision: null, approval: pendingApproval(), progress: [] };
  for (const id of PLAN_IDS) {
    const path = `${PHASE}/${id}-PLAN.md`, bytes = readFileSync(resolve(root, path));
    files.set(path, bytes); baseline.set(path, bytes); batch.planDigests[id] = sha256(bytes);
    if (id !== '05-01') {
      const c = planContract(bytes.toString());
      batch.coverage[id] = { tasks: c.tasks, paths: Object.fromEntries(c.paths.map(p => [p, [RECORDS[0]]])) };
      for (const p of c.paths) { baseline.set(p, Buffer.from(`baseline:${p}`)); files.set(p, baseline.get(p)); }
    }
  }
  for (const p of NO_CHANGE) { baseline.set(p, Buffer.from(`protected:${p}`)); files.set(p, baseline.get(p)); }
  for (const p of [...new Set([...NO_CHANGE, ...Object.values(batch.coverage).flatMap(c => Object.keys(c.paths))])]) batch.baselineFiles[p] = hash(baseline.get(p));
  const inventory = Object.keys(batch.baselineFiles).map(p => `\x60${p}\x60`).join('\n');
  files.set(RECORDS[0], Buffer.from(inventory + jsonBlock(batch.operationCoverage)));
  files.set(RECORDS[1], Buffer.from(jsonBlock(batch.tokenProposal)));
  for (const p of RECORDS) batch.records[p] = hash(files.get(p));
  for (const p of CONTROLS) { files.set(p, Buffer.from(p)); batch.controlDigests[p] = hash(files.get(p)); }
  for (const p of REFERENCES) { files.set(p, Buffer.from(p)); baseline.set(p, files.get(p)); batch.referenceDigests[p] = hash(files.get(p)); }
  batch.operationCoverageDigest = sha256(canonical(batch.operationCoverage));
  const io = { head: revision, tree: () => tree, ancestor: () => true, manifestHistory: () => [],
    read: p => files.get(p) ?? null, readAt: (_, p) => baseline.get(p) ?? null,
    changed: () => [...new Set([...files.keys(), ...baseline.keys()])].filter(p => hash(files.get(p) ?? null) !== hash(baseline.get(p) ?? null)) };
  return { batch, files, baseline, io };
}
function approve(f) {
  f.batch.status = 'APPROVED'; f.batch.reviewedRevision = revision;
  f.batch.approval = { operator: 'Review Operator', date: '2026-11-09', decision: 'APPROVE', wholeBatch: true,
    batchDigestConfirmed: batchDigest(f.batch), recordDigestsConfirmed: structuredClone(f.batch.records),
    controlDigestsConfirmed: structuredClone(f.batch.controlDigests), planDigestsConfirmed: structuredClone(f.batch.planDigests) };
  return f;
}
function observe(f, plan, task, status = 'completed', path = f.batch.coverage[plan].tasks[task - 1].paths[0]) {
  const before = hash(f.files.get(path) ?? null), bytes = Buffer.from(`observation:${f.batch.progress.length}:${path}`);
  const files = { [path]: { before, after: hash(bytes) } }, diffSha256 = sha256(canonical(files));
  f.files.set(path, bytes);
  f.batch.progress.push({ sequence: f.batch.progress.length + 1, owner: 'orchestrator', plan, task, status,
    baselineHead: revision, batchDigest: batchDigest(f.batch), files, diffSha256,
    contractReview: { operator: 'Review Operator', date: '2026-11-09', decision: 'compatible',
      acceptedBehavior: 'Exact task behavior reviewed against the frozen proposal.', diffSha256 } });
}

test('pending verifies without authorizing implementation; all prospective approvals are injected fixtures', () => {
  const f = fixture();
  assert.match(verify(f.batch, f.io, 'pending').status, /no implementation authorized/);
  for (const mode of ['approved', 'implementation']) assert.throws(() => verify(f.batch, f.io, mode, '05-02'), /pending/);
});
test('exact attributed fixture approval permits only first serial task', () => {
  const f = approve(fixture());
  assert.equal(verify(f.batch, f.io, 'approved').nextTask, 1);
  assert.equal(verify(f.batch, f.io, 'implementation', '05-02').nextTask, 1);
  for (const id of PLANS.slice(1)) assert.throws(() => verify(f.batch, f.io, 'implementation', id), /Predecessor/);
});
for (const [name, mutate] of [
  ['partial decision', f => { f.batch.approval.wholeBatch = false; }],
  ['missing operator', f => { f.batch.approval.operator = null; }],
  ['synthetic operator', f => { f.batch.approval.operator = 'automatic'; }],
  ['impossible calendar date', f => { f.batch.approval.date = '2026-02-30'; }],
  ['hold decision', f => { f.batch.approval.decision = 'HOLD'; }],
  ['missing reviewed revision', f => { f.batch.reviewedRevision = null; }],
  ['wrong batch agreement', f => { f.batch.approval.batchDigestConfirmed = '0'.repeat(64); }],
  ['wrong record agreement', f => { f.batch.approval.recordDigestsConfirmed = {}; }],
  ['wrong control agreement', f => { f.batch.approval.controlDigestsConfirmed = {}; }],
  ['wrong plan agreement', f => { f.batch.approval.planDigestsConfirmed = {}; }],
  ['wrong ancestry', f => { f.io.ancestor = () => false; }],
]) test(`approval refuses ${name}`, () => {
  const f = approve(fixture()); mutate(f); assert.throws(() => verify(f.batch, f.io, 'approved'));
});
for (const [name, mutate] of [
  ['record bytes', f => f.files.set(RECORDS[0], Buffer.from('changed'))],
  ['control bytes', f => f.files.set(CONTROLS[0], Buffer.from('changed'))],
  ['test control deletion', f => f.files.delete(CONTROLS[1])],
  ['reference bytes', f => f.files.set(REFERENCES[0], Buffer.from('changed'))],
  ['plan bytes', f => f.files.set(`${PHASE}/05-04-PLAN.md`, Buffer.from('changed'))],
  ['missing plan digest', f => { delete f.batch.planDigests['05-07']; }],
  ['missing record', f => { delete f.batch.records[RECORDS[1]]; }],
  ['wrong tree', f => { f.batch.baselineTree = 'c'.repeat(40); }],
  ['dirty initial tree', f => { f.batch.initialWorkingTree = { extra: 'dirty' }; }],
  ['wrong baseline hash', f => { f.batch.baselineFiles[NO_CHANGE[0]] = '0'.repeat(64); }],
  ['omitted baseline path', f => { delete f.batch.baselineFiles[NO_CHANGE[0]]; }],
  ['omitted coverage path', f => { delete f.batch.coverage['05-02'].paths['pnpm-lock.yaml']; }],
  ['changed task behavior', f => { f.batch.coverage['05-02'].tasks[0].behaviorSha256 = '0'.repeat(64); }],
  ['changed operation coverage', f => { f.batch.operationCoverage.operationId = 'other'; }],
  ['changed token proposal', f => { f.batch.tokenProposal.knownConflicts.push('exception'); }],
  ['pending progress', f => { f.batch.progress.push({}); }],
  ['pending identity', f => { f.batch.approval.operator = 'Review Operator'; }],
  ['pending reviewed revision', f => { f.batch.reviewedRevision = revision; }],
]) test(`pending refuses ${name}`, () => { const f = fixture(); mutate(f); assert.throws(() => verify(f.batch, f.io, 'pending')); });
test('orchestrator state bookkeeping is not drift, in pending and implementation modes', () => {
  assert.deepEqual(BOOKKEEPING, ['STATE', 'ROADMAP', 'REQUIREMENTS'].map(n => `.planning/workstreams/lms/${n}.md`));
  const f = fixture();
  for (const p of BOOKKEEPING) { f.baseline.set(p, Buffer.from(`before:${p}`)); f.files.set(p, Buffer.from(`after:${p}`)); }
  assert.match(verify(f.batch, f.io, 'pending').status, /no implementation authorized/);
  approve(f);
  assert.match(verify(f.batch, f.io, 'implementation', '05-02').status, /verified/);
});
for (const path of ['.planning/workstreams/lms/PROJECT.md', '.planning/workstreams/csrm/STATE.md', '.planning/STATE.md'])
  test(`bookkeeping exception does not extend to ${path}`, () => {
    const f = approve(fixture()); f.files.set(path, Buffer.from('unexpected'));
    assert.throws(() => verify(f.batch, f.io, 'implementation', '05-02'), /drift/);
  });
for (const [name, path, remove] of [
  ['untracked file', 'apps/lms/new-uncovered.ts'],
  ['generated client', 'apps/csrm/src/lib/api/generated/schema.d.ts'],
  ['deleted covered file', 'pnpm-lock.yaml', true],
  ['future-plan file', 'packages/design-tokens/edbright.css'],
  ['identity schema', NO_CHANGE[0]],
  ['CSRM grants', 'docs/references/idambox-csrm-role-function-api-catalogue.json'],
  ['BProton tokens', 'packages/design-tokens/bproton.css'],
  ['unlisted root configuration', 'uncovered-config.json'],
]) test(`drift refuses ${name}`, () => {
  const f = approve(fixture()); if (remove) f.files.delete(path); else f.files.set(path, Buffer.from('unexpected'));
  assert.throws(() => verify(f.batch, f.io, 'implementation', '05-02'), /drift/);
});
test('serial observations reconcile overlapping working-tree changes without commits', () => {
  const f = approve(fixture());
  observe(f, '05-02', 1, 'in-progress');
  assert.equal(verify(f.batch, f.io, 'implementation', '05-02').nextTask, 1);
  observe(f, '05-02', 1); observe(f, '05-02', 2); observe(f, '05-02', 3);
  assert.equal(verify(f.batch, f.io, 'implementation', '05-03').nextTask, 1);
  assert.throws(() => verify(f.batch, f.io, 'implementation', '05-02'), /future-plan/);
  observe(f, '05-03', 1); observe(f, '05-03', 2); observe(f, '05-03', 3);
  assert.equal(verify(f.batch, f.io, 'implementation', '05-04').nextPlan, '05-04');
});
for (const [name, mutate] of [
  ['future plan before predecessor', f => observe(f, '05-03', 1)],
  ['skipped task', f => observe(f, '05-02', 2)],
  ['wrong owner', f => { observe(f, '05-02', 1); f.batch.progress[0].owner = 'executor'; }],
  ['missing behavior review', f => { observe(f, '05-02', 1); delete f.batch.progress[0].contractReview; }],
  ['rebased before hash', f => { observe(f, '05-02', 1); f.batch.progress[0].files['apps/lms/package.json'].before = null; }],
  ['wrong batch provenance', f => { observe(f, '05-02', 1); f.batch.progress[0].batchDigest = '0'.repeat(64); }],
  ['wrong baseline provenance', f => { observe(f, '05-02', 1); f.batch.progress[0].baselineHead = 'c'.repeat(40); }],
  ['outside task scope', f => observe(f, '05-02', 1, 'completed', 'packages/design-tokens/edbright.css')],
  ['unobserved subsequent edit', f => { observe(f, '05-02', 1); f.files.set('apps/lms/package.json', Buffer.from('later')); }],
]) test(`progress refuses ${name}`, () => { const f = approve(fixture()); mutate(f); assert.throws(() => verify(f.batch, f.io, 'implementation', '05-02')); });
test('recorded progress cannot be rewritten or removed', () => {
  const f = approve(fixture()); observe(f, '05-02', 1);
  f.baseline.set(MANIFEST, Buffer.from(jsonBlock(f.batch)));
  f.batch.progress = [];
  assert.throws(() => verify(f.batch, f.io, 'approved'), /Rewritten/);
});
test('recorded approval cannot be replaced by a fresh digest agreement', () => {
  const f = approve(fixture()); f.baseline.set(MANIFEST, Buffer.from(jsonBlock(f.batch)));
  f.batch.approval.operator = 'Another Operator';
  assert.throws(() => verify(f.batch, f.io, 'approved'), /Rewritten/);
});
test('path escapes, Windows paths, metadata paths and malformed manifests refuse', () => {
  for (const p of ['/tmp/external', '../external', 'a/../b', 'a//b', './a', 'a\\b', 'C:/a', '.git/config', 'a/.GIT/config', 'a\0b']) assert.throws(() => safePath(p));
  for (const text of ['', jsonBlock({}) + jsonBlock({}), '```json\ninvalid\n```']) assert.throws(() => parseManifest(text));
});
test('repository reader refuses leaf, ancestor and dangling symbolic paths', () => {
  const tmp = resolve(root, '.planning/tmp/lms-phase5-05-01');
  mkdirSync(tmp, { recursive: true });
  const dir = mkdtempSync(resolve(tmp, 'reader-'));
  try {
    symlinkSync(resolve(root, 'package.json'), resolve(dir, 'leaf'));
    symlinkSync(root, resolve(dir, 'ancestor'));
    symlinkSync(resolve(dir, 'missing'), resolve(dir, 'dangling'));
    const io = repositoryIO(dir);
    for (const path of ['leaf', 'ancestor/package.json', 'ancestor/missing/file', 'dangling']) assert.throws(() => io.read(path), /symbolic/);
    assert.equal(io.read('ordinary-missing'), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('real manifest: --approved fails while PENDING and passes once APPROVED; nothing is written', () => {
  const io = repositoryIO(root), before = io.read(MANIFEST), batch = parseManifest(before.toString());
  assert.ok(['PENDING', 'APPROVED'].includes(batch.status));
  if (batch.status === 'PENDING') assert.deepEqual(batch.approval, pendingApproval());
  const result = spawnSync(process.execPath, [resolve(root, CONTROLS[0]), '--approved'], { cwd: root, encoding: 'utf8' });
  if (batch.status === 'PENDING') { assert.equal(result.status, 1); assert.match(result.stderr, /pending|Rewritten/); }
  else assert.equal(result.status, 0, result.stderr);
  assert.equal(sha256(io.read(MANIFEST)), sha256(before));
  // Commits after the reviewed baseline are allowed; the baseline must stay in HEAD's ancestry.
  assert.equal(spawnSync('git', ['merge-base', '--is-ancestor', batch.baselineHead, 'HEAD'], { cwd: root }).status, 0);
});

// Amendment fixtures: the operator reviewed `priorRev`; HEAD holds whichever manifest the case commits.
const priorRev = 'c'.repeat(40), renewedRev = 'd'.repeat(40);
function amend(f, { plan = '05-03', prior } = {}) {
  const priorBatch = structuredClone(prior ?? f.batch);
  const path = `${PHASE}/${plan}-PLAN.md`;
  // Borrow a path already on the baseline surface, so only the plan contract changes.
  const added = f.batch.coverage['05-04'].tasks[0].paths[0];
  const bytes = Buffer.from(f.files.get(path).toString().replace('autonomous:', `  - "${added}"\nautonomous:`)
    .replace('</files>', `, ${added}</files>`));
  f.files.set(path, bytes); f.batch.planDigests[plan] = sha256(bytes);
  const c = planContract(bytes.toString());
  f.batch.coverage[plan] = { tasks: c.tasks, paths: Object.fromEntries(c.paths.map(p => [p, [RECORDS[0]]])) };
  f.batch.amendments = [{ number: 1, priorBatchDigest: batchDigest(priorBatch), priorReviewedRevision: priorRev,
    plans: [plan], reason: 'Declare the shell dependencies in the first plan that needs them.' }];
  f.batch.status = 'PENDING'; f.batch.reviewedRevision = null; f.batch.approval = pendingApproval();
  return { priorBatch };
}
function revisions(f, manifests) {
  const readAt = f.io.readAt;
  f.io.readAt = (rev, p) => p === MANIFEST && rev in manifests ? Buffer.from(jsonBlock(manifests[rev])) : readAt(rev, p);
}
function amendedFixture() {
  const f = approve(fixture()); observe(f, '05-02', 1);
  const approvedBefore = structuredClone(f.batch);
  const pendingPrior = structuredClone(f.batch); pendingPrior.status = 'PENDING'; pendingPrior.reviewedRevision = null;
  pendingPrior.approval = pendingApproval(); pendingPrior.progress = [];
  const { priorBatch } = amend(f, { prior: pendingPrior });
  return { f, approvedBefore, priorBatch: pendingPrior };
}
test('a pending amendment keeps committed observations and authorizes nothing', () => {
  const { f, approvedBefore, priorBatch } = amendedFixture();
  revisions(f, { [revision]: approvedBefore, [priorRev]: priorBatch });
  assert.match(verify(f.batch, f.io, 'pending').status, /no implementation authorized/);
  assert.throws(() => verify(f.batch, f.io, 'implementation', '05-02'), /pending/);
});
test('a renewed approval of the amendment accepts earlier observations and continues the cursor', () => {
  const { f, priorBatch } = amendedFixture();
  f.batch.status = 'APPROVED'; f.batch.reviewedRevision = renewedRev;
  approve(f); f.batch.reviewedRevision = renewedRev;
  revisions(f, { [revision]: f.batch, [priorRev]: priorBatch });
  const result = verify(f.batch, f.io, 'implementation', '05-02');
  assert.equal(result.nextPlan, '05-02'); assert.equal(result.nextTask, 2);
});
for (const [name, mutate] of [
  ['an amendment bound to another batch digest', f => { f.batch.amendments[0].priorBatchDigest = '0'.repeat(64); }],
  ['an amended plan the amendment does not name', f => { f.batch.amendments[0].plans = ['05-04']; }],
  ['an amendment naming the preparation plan', f => { f.batch.amendments[0].plans = ['05-01']; }],
  ['an amendment without a reason', f => { f.batch.amendments[0].reason = 'x'; }],
  ['a pending amendment that drops observations', f => { f.batch.progress = []; }],
  ['a pending amendment that alters an observation', f => { f.batch.progress[0].task = 2; }],
  ['a pending amendment that adds an observation', f => { f.batch.progress.push(structuredClone(f.batch.progress[0])); }],
]) test(`amendment refuses ${name}`, () => {
  const { f, approvedBefore, priorBatch } = amendedFixture();
  revisions(f, { [revision]: approvedBefore, [priorRev]: priorBatch });
  mutate(f);
  assert.throws(() => verify(f.batch, f.io, 'pending'));
});
test('renewed approval must review a revision after the amended one', () => {
  const { f, priorBatch } = amendedFixture();
  approve(f); f.batch.reviewedRevision = priorRev;
  revisions(f, { [revision]: f.batch, [priorRev]: priorBatch });
  assert.throws(() => verify(f.batch, f.io, 'approved'), /Reviewed revision/);
});
test('an unamended plan edit still refuses', () => {
  const f = approve(fixture());
  const path = `${PHASE}/05-04-PLAN.md`;
  f.files.set(path, Buffer.from(f.files.get(path).toString() + '\n'));
  f.batch.planDigests['05-04'] = sha256(f.files.get(path));
  assert.throws(() => verify(f.batch, f.io, 'approved'), /Changed plan contract/);
});

// Amendment 10: operator-merged commits recorded as integrations bound to their exact diff.
const from = 'e'.repeat(40), to = 'f'.repeat(40);
function integrated(f, afterProgress = f.batch.progress.length) {
  const surface = f.batch.coverage['05-07'].tasks[0].paths[0], extra = 'docker/integrated.yaml', notes = BOOKKEEPING[1];
  const at = new Map([[from, new Map(f.baseline)], [to, new Map(f.baseline)]]);
  for (const p of [surface, notes]) at.get(from).set(p, f.files.get(p) ?? Buffer.from(`notes-before:${p}`));
  at.get(to).set(surface, Buffer.from('integrated surface')); at.get(to).set(extra, Buffer.from('integrated extra'));
  at.get(to).set(notes, Buffer.from('integrated notes'));
  const paths = [surface, extra, notes];
  const files = Object.fromEntries(paths.map(p => [p, { before: hash(at.get(from).get(p) ?? null), after: hash(at.get(to).get(p) ?? null) }]));
  const readAt = f.io.readAt;
  f.io.readAt = (rev, p) => at.has(rev) ? at.get(rev).get(p) ?? null : readAt(rev, p);
  f.io.between = () => paths;
  for (const p of paths) f.files.set(p, at.get(to).get(p));
  f.batch.integrations = [{ number: 1, from, to, afterProgress, operator: 'Review Operator', date: '2026-11-11',
    reason: 'Operator merged an upstream pull request into the phase branch.', files, filesSha256: sha256(canonical(files)) }];
  return { surface, extra, notes, files };
}
test('an integration accepts exactly the operator-merged diff on top of the observed tree', () => {
  const f = fixture(); integrated(f);
  assert.match(verify(f.batch, f.io, 'pending').status, /no implementation authorized/);
  approve(f);
  assert.match(verify(f.batch, f.io, 'approved').status, /verified/);
});
test('the integration is part of the approved batch digest', () => {
  const f = fixture(); const before = batchDigest(f.batch); integrated(f);
  assert.notEqual(batchDigest(f.batch), before);
});
for (const [name, mutate, message] of [
  ['a file outside the commit diff', (f, g) => { f.io.between = () => [g.surface, g.extra]; }, /exact commit diff/],
  ['an omitted diff file', (f, g) => { f.io.between = () => [g.surface, g.extra, g.notes, 'docker/other.yaml']; }, /exact commit diff/],
  ['a stale file digest', f => { const [g] = f.batch.integrations; const p = Object.keys(g.files)[0]; g.files[p].after = '0'.repeat(64); g.filesSha256 = sha256(canonical(g.files)); }, /digest mismatch/],
  ['an unbound file list', f => { f.batch.integrations[0].filesSha256 = '0'.repeat(64); }, /exact commit diff/],
  ['a protected path', (f, g) => { const [i] = f.batch.integrations; i.files[NO_CHANGE[0]] = { before: hash(f.baseline.get(NO_CHANGE[0])), after: '1'.repeat(64) }; i.filesSha256 = sha256(canonical(i.files)); f.io.between = () => [g.surface, g.extra, g.notes, NO_CHANGE[0]]; }, /protected or review input/],
  ['a plan file', (f, g) => { const p = `${PHASE}/05-07-PLAN.md`; const [i] = f.batch.integrations; i.files[p] = { before: hash(f.baseline.get(p)), after: '1'.repeat(64) }; i.filesSha256 = sha256(canonical(i.files)); f.io.between = () => [g.surface, g.extra, g.notes, p]; }, /protected or review input/],
  ['a commit outside the current ancestry', f => { const ancestor = f.io.ancestor; f.io.ancestor = (a, b) => !(a === to) && ancestor(a, b); }, /ancestry/],
  ['a synthetic operator', f => { f.batch.integrations[0].operator = 'automatic'; }, /Invalid integration/],
  ['a future observation count', f => { f.batch.integrations[0].afterProgress = 5; }, /Invalid integration/],
  ['a diff that does not follow the observed tree', (f, g) => { const [i] = f.batch.integrations; i.files[g.surface].before = hash(Buffer.from('elsewhere')); i.filesSha256 = sha256(canonical(i.files)); f.io.readAt = (rev, p) => rev === from && p === g.surface ? Buffer.from('elsewhere') : (rev === to ? null : null) ?? f.baseline.get(p) ?? null; }, /digest mismatch|follow the observed tree/],
]) test(`integration refuses ${name}`, () => {
  const f = fixture(); const g = integrated(f); mutate(f, g); approve(f);
  assert.throws(() => verify(f.batch, f.io, 'approved'), message);
});
test('without an integration the merged files are drift', () => {
  const f = fixture(); integrated(f); delete f.batch.integrations; approve(f);
  assert.throws(() => verify(f.batch, f.io, 'approved'), /drift/);
});
test('an integration recorded after observations keeps them valid through its amendment', () => {
  const f = approve(fixture()); for (const task of [1, 2, 3]) observe(f, '05-02', task);
  const prior = structuredClone(f.batch);
  integrated(f, 3);
  f.batch.amendments = [{ number: 1, priorBatchDigest: batchDigest(prior), priorReviewedRevision: priorRev,
    plans: ['05-07'], reason: 'Record the operator-merged pull request as reviewed upstream work.' }];
  approve(f); f.batch.reviewedRevision = renewedRev;
  revisions(f, { [revision]: f.batch, [priorRev]: prior });
  assert.equal(verify(f.batch, f.io, 'implementation', '05-03').nextPlan, '05-03');
  f.batch.integrations[0].afterProgress = 2; f.batch.integrations[0].filesSha256 = sha256(canonical(f.batch.integrations[0].files));
  assert.throws(() => verify(f.batch, f.io, 'implementation', '05-03'));
});

// WR-07: committed manifest history keeps decisions and appends progress; verification reports are not drift.
test('phase verification reports are not drift; other phase files still are', () => {
  const f = approve(fixture());
  for (const path of VERIFICATION_ARTEFACTS) f.files.set(path, Buffer.from('report'));
  assert.match(verify(f.batch, f.io, 'implementation', '05-02').status, /verified/);
  f.files.set(`${PHASE}/05-NOTES.md`, Buffer.from('unexpected'));
  assert.throws(() => verify(f.batch, f.io, 'implementation', '05-02'), /drift/);
});
test('committed history: appends, approvals and bound amendments are kept; rewrites are refused', () => {
  const approved = approve(fixture()).batch;
  const observed = structuredClone(approved); observed.progress = [{ sequence: 1 }];
  assert.equal(historyKept(approved, observed), true);
  const rewritten = structuredClone(observed); rewritten.progress = [{ sequence: 1, edited: true }];
  assert.equal(historyKept(observed, rewritten), false);
  const reDecided = structuredClone(observed); reDecided.approval = { ...reDecided.approval, operator: 'Someone Else' };
  assert.equal(historyKept(observed, reDecided), false);
  const unbound = structuredClone(observed); unbound.integrations = [{ number: 1 }];
  assert.equal(historyKept(observed, unbound), false);
  const amended = structuredClone(unbound); amended.status = 'PENDING'; amended.reviewedRevision = null; amended.approval = pendingApproval();
  amended.amendments = [{ number: 1, priorBatchDigest: batchDigest(observed), plans: ['05-03'], reason: 'x'.repeat(20) }];
  assert.equal(historyKept(observed, amended), true);
  const reApproved = structuredClone(amended); reApproved.status = 'APPROVED';
  assert.equal(historyKept(amended, reApproved), true);
});
test('verify refuses a rewritten committed history', () => {
  const f = approve(fixture());
  const rewritten = structuredClone(f.batch); rewritten.progress = [{ sequence: 9 }];
  f.io.manifestHistory = () => [structuredClone(rewritten), structuredClone(f.batch)];
  assert.throws(() => verify(f.batch, f.io, 'approved'), /Rewritten committed batch history/);
});
