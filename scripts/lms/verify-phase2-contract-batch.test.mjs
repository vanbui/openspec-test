import test from 'node:test';
import assert from 'node:assert/strict';
import { verify, sha256, PHASE, MANIFEST, RECORDS, CONTROLS, NO_CHANGE, parseManifest } from './verify-phase2-contract-batch.mjs';

const OUTBOX = 'apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json';
const rev = digit => digit.repeat(40);
function fixture(approved = false) {
  const baseline = rev('1'), review = rev('2');
  const initial = new Map(NO_CHANGE.map(path => [path, Buffer.from('retained schema')]));
  initial.set(OUTBOX, Buffer.from('old outbox schema'));
  const files = new Map(initial), snapshots = new Map(), patches = new Map(), merges = new Map();
  const batch = { version: 1, batch: 'lms-phase2-02-01', baselineHead: baseline, baselineTree: rev('a'),
    initialWorkingTree: {}, reviewedRevision: 'PENDING_REVIEW_COMMIT', records: {}, controlDigests: {}, planDigests: {},
    coverage: {}, baselineFiles: Object.fromEntries([...initial].map(([path, value]) => [path, sha256(value)])),
    approval: { operator: 'pending', date: 'pending', decision: 'pending', wholeBatch: false, recordDigestsConfirmed: 'pending' }, progress: [] };
  let inventory = '';
  for (let index = 3; index <= 18; index++) {
    const plan = `02-${String(index).padStart(2, '0')}`;
    const paths = [`packages/p${index}/package.json`, 'pnpm-lock.yaml', ...(index === 13 ? [OUTBOX, NO_CHANGE[0]] : [])];
    const text = `files_modified:\n${paths.map(path => `  - "${path}"`).join('\n')}\nautonomous: true\n<task type="auto"><files>${paths.join(', ')}</files></task>\n<task type="auto"><files>${paths.join(', ')}</files></task>`;
    files.set(`${PHASE}/${plan}-PLAN.md`, Buffer.from(text));
    initial.set(`${PHASE}/${plan}-PLAN.md`, Buffer.from(text));
    batch.planDigests[plan] = sha256(text);
    batch.coverage[plan] = Object.fromEntries(paths.map(path => [path, [RECORDS[2]]]));
    for (const path of paths) { batch.baselineFiles[path] = initial.has(path) ? sha256(initial.get(path)) : null; inventory += `\`${path}\`\n`; }
  }
  for (const path of RECORDS) {
    const text = `# Proposal\ncsrm lms iam pending whole-batch approval\n${inventory}`;
    files.set(path, Buffer.from(text)); batch.records[path] = sha256(text);
  }
  for (const path of CONTROLS) { files.set(path, Buffer.from('verifier control')); batch.controlDigests[path] = sha256('verifier control'); }
  snapshots.set(baseline, new Map(initial));
  const save = revision => {
    files.set(MANIFEST, Buffer.from('```json\n' + JSON.stringify(batch) + '\n```'));
    snapshots.set(revision, new Map(files));
  };
  // Snapshot contains the placeholder, just as the future reviewed commit will.
  save(review);
  if (approved) {
    batch.reviewedRevision = review;
    batch.approval = { operator: 'fixture-operator', date: '2026-10-23', decision: 'APPROVE', wholeBatch: true,
      recordDigestsConfirmed: { ...batch.records } };
  }
  const io = { head: rev('f'), read: path => files.get(path) ?? null,
    readAt: (revision, path) => snapshots.get(revision)?.get(path) ?? null,
    tree: () => rev('a'), ancestor: () => true, parents: revision => merges.get(revision) ?? [],
    changed: () => [...new Set([...files.keys(), ...initial.keys()])].filter(path =>
      (files.get(path)?.toString() ?? null) !== (initial.get(path)?.toString() ?? null)),
    diff: (parent, revision) => patches.get(revision) };
  function progress(plan, task, parent, revision, changes, status = 'completed') {
    const before = new Map(snapshots.get(parent));
    for (const [path, text] of Object.entries(changes)) text === null ? files.delete(path) : files.set(path, Buffer.from(text));
    const bytes = Buffer.from(JSON.stringify(changes));
    patches.set(revision, { paths: Object.keys(changes), bytes });
    const event = { sequence: batch.progress.length + 1, plan, task, status, parent, revision,
      files: Object.fromEntries(Object.keys(changes).map(path => [path, {
        before: before.has(path) ? sha256(before.get(path)) : null,
        after: files.has(path) ? sha256(files.get(path)) : null }])), diffSha256: sha256(bytes),
      contractReview: { operator: 'fixture-reviewer', date: '2026-10-23', decision: 'compatible',
        acceptedBehavior: 'Reviewed exact diff; preserves approved package contracts.', diffSha256: sha256(bytes) } };
    batch.progress.push(event); save(revision); return event;
  }
  // A merge from the default branch: the source branch carries exactly the merged bytes.
  function integration(firstParent, source, revision, changes) {
    const merged = new Map(snapshots.get(firstParent));
    for (const [path, text] of Object.entries(changes)) {
      if (text === null) { files.delete(path); merged.delete(path); } else { files.set(path, Buffer.from(text)); merged.set(path, Buffer.from(text)); }
    }
    snapshots.set(source, new Map(merged)); merges.set(revision, [firstParent, source]);
    const bytes = Buffer.from(`merge ${JSON.stringify(changes)}`);
    patches.set(revision, { paths: [...Object.keys(changes), 'apps/csrm/app/page.tsx'], bytes });
    const before = snapshots.get(firstParent);
    const item = { afterSequence: batch.progress.length, revision, firstParent, source, diffSha256: sha256(bytes),
      files: Object.fromEntries(Object.keys(changes).sort().map(path => [path, {
        before: before.has(path) ? sha256(before.get(path)) : null, after: merged.has(path) ? sha256(merged.get(path)) : null }])),
      contractReview: { operator: 'fixture-operator', date: '2026-10-24', decision: 'compatible',
        acceptedBehavior: 'Reviewed the merged surface files; batch contracts are unchanged.', diffSha256: sha256(bytes) } };
    (batch.integrations ??= []).push(item);
    // The amendment that admits the merge is part of the reviewed manifest.
    save(revision); snapshots.get(review).set(MANIFEST, files.get(MANIFEST));
    return item;
  }
  // A reviewed single-parent fix after the merge, attached to the latest integration.
  function correction(parent, revision, changes) {
    const before = new Map(snapshots.get(parent));
    for (const [path, text] of Object.entries(changes)) text === null ? files.delete(path) : files.set(path, Buffer.from(text));
    merges.set(revision, [parent]);
    const bytes = Buffer.from(`fix ${JSON.stringify(changes)}`);
    patches.set(revision, { paths: Object.keys(changes), bytes });
    snapshots.set(revision, new Map(files));
    const item = { parent, revision, diffSha256: sha256(bytes),
      files: Object.fromEntries(Object.keys(changes).map(path => [path, {
        before: before.has(path) ? sha256(before.get(path)) : null, after: files.has(path) ? sha256(files.get(path)) : null }])),
      contractReview: { operator: 'fixture-operator', date: '2026-10-24', decision: 'compatible',
        acceptedBehavior: 'Moves the merged routes onto the approved strategy.', diffSha256: sha256(bytes) } };
    (batch.integrations.at(-1).corrections ??= []).push(item);
    save(revision); snapshots.get(review).set(MANIFEST, files.get(MANIFEST));
    return item;
  }
  return { batch, io, files, snapshots, progress, review, save, integration, correction };
}
const run = (f, mode = 'pending', plan) => verify(f.batch, f.io, mode, plan);

test('pending batch is structurally complete and authorizes nothing', () => {
  assert.match(run(fixture()).status, /pending approval/);
});
test('pending mode rejects even apparently complete synthetic approval', () => assert.throws(() => run(fixture(true)), /synthetic/));
test('approval rejects placeholder independently of decision fields', () => {
  const f = fixture(true); f.batch.reviewedRevision = 'PENDING_REVIEW_COMMIT';
  assert.throws(() => run(f, 'approved'), /revision pending/);
});
for (const field of ['operator', 'date', 'decision', 'wholeBatch', 'recordDigestsConfirmed']) {
  test(`approval rejects missing ${field}`, () => {
    const f = fixture(true); delete f.batch.approval[field]; assert.throws(() => run(f, 'approved'), /operator approval/);
  });
}
test('approval rejects invalid calendar date', () => {
  const f = fixture(true); f.batch.approval.date = '2026-02-30'; assert.throws(() => run(f, 'approved'), /operator approval/);
});
test('complete attributed approval binds committed records', () => assert.equal(run(fixture(true), 'approved').records, 4));
test('missing proposal fails', () => { const f = fixture(); f.files.delete(RECORDS[0]); assert.throws(() => run(f), /Missing or changed/); });
test('changed proposal fails', () => { const f = fixture(); f.files.set(RECORDS[0], Buffer.from('amended')); assert.throws(() => run(f), /Missing or changed/); });
test('material amendment cannot be blessed by refreshing live digests', () => {
  const f = fixture(true); const text = Buffer.from('csrm lms iam pending whole-batch approval amended contract');
  f.files.set(RECORDS[0], text); f.batch.records[RECORDS[0]] = sha256(text);
  f.batch.approval.recordDigestsConfirmed = { ...f.batch.records };
  assert.throws(() => run(f, 'approved'), /Material contract/);
});
test('reviewed bytes must actually match', () => {
  const f = fixture(true); f.snapshots.get(f.review).set(RECORDS[0], Buffer.from('other'));
  assert.throws(() => run(f, 'approved'), /Reviewed bytes/);
});
test('wrong ancestry fails', () => { const f = fixture(true); f.io.ancestor = () => false; assert.throws(() => run(f, 'approved'), /ancestry/); });
test('incomplete path coverage fails', () => { const f = fixture(); delete f.batch.coverage['02-09']['pnpm-lock.yaml']; assert.throws(() => run(f), /affected paths/); });
test('plan amendment requires review', () => {
  const f = fixture(); f.files.set(`${PHASE}/02-03-PLAN.md`, Buffer.from('new plan')); assert.throws(() => run(f), /Changed plan contract/);
});
test('baseline tampering fails', () => { const f = fixture(); f.batch.baselineFiles[NO_CHANGE[0]] = null; assert.throws(() => run(f), /Baseline file mismatch/); });
test('pending mode rejects production edit', () => {
  const f = fixture(); f.files.set(NO_CHANGE[0], Buffer.from('changed')); assert.throws(() => run(f), /drift/);
});
test('authorized 02-03 edits are accepted before 02-04', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'packages/p3/package.json': 'strict package' });
  assert.equal(run(f, 'implementation', '02-04').progress, 1);
});
function amendedAfterProgress(progressBase) {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'packages/p3/package.json': 'strict package' });
  if (progressBase) f.batch.progressBase = progressBase;
  f.batch.reviewedRevision = rev('5'); f.save(rev('5'));
  // The re-review commit follows the existing observation, so the observation predates it.
  f.io.ancestor = (a, b) => !(a === rev('5') && b === f.review);
  return f;
}
test('approved amendment after progress needs the earlier reviewed revision as progress base', () => {
  assert.throws(() => run(amendedAfterProgress(), 'implementation', '02-04'), /ancestry/);
  assert.equal(run(amendedAfterProgress(rev('2')), 'implementation', '02-04').progress, 1);
});
test('progress base outside the baseline-to-review range fails', () => {
  const f = amendedAfterProgress(rev('2'));
  f.io.ancestor = (a, b) => !(a === rev('2') && b === rev('5')) && !(a === rev('5') && b === f.review);
  assert.throws(() => run(f, 'implementation', '02-04'), /progress base/);
});
test('legitimate later serial overlap uses observed post-task digest', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'first link' });
  f.progress('02-04', 1, rev('3'), rev('4'), { 'pnpm-lock.yaml': 'second link' });
  assert.equal(run(f, 'implementation', '02-05').progress, 2);
});
test('in-progress observation is accepted only as the final serial entry', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'first' }, 'in-progress');
  assert.equal(run(f, 'implementation', '02-04').progress, 1);
  f.progress('02-04', 1, rev('3'), rev('4'), { 'pnpm-lock.yaml': 'second' });
  assert.throws(() => run(f, 'implementation', '02-05'), /Nonserial/);
});
test('approved mode deliberately does not require restored implementation tree', () => {
  const f = fixture(true); f.files.set('pnpm-lock.yaml', Buffer.from('implementation')); assert.equal(run(f, 'approved').records, 4);
});
test('path membership without behavior review fails', () => {
  const f = fixture(true); const event = f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'changed contract' });
  event.contractReview.decision = 'pending'; assert.throws(() => run(f, 'implementation', '02-04'), /behavior review/);
});
test('unrelated changed path on the contract surface fails', () => {
  const f = fixture(true); f.files.set('apps/backend/src/platform/unrelated.ts', Buffer.from('oops')); assert.throws(() => run(f, 'implementation', '02-03'), /drift/);
});
test('changes outside the contract surface do not invalidate the batch', () => {
  const f = fixture(); f.files.set('LICENSE', Buffer.from('licence')); f.files.set('apps/csrm/app/page.tsx', Buffer.from('merged'));
  assert.equal(run(f).status, 'pending approval; no implementation authorized');
});
test('progress cannot authorize an unrelated path', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'unrelated.txt': 'oops' });
  assert.throws(() => run(f, 'implementation', '02-04'), /Unapproved progress/);
});
test('unexplained overlap between tasks fails', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'first' });
  f.snapshots.get(rev('3')).set('pnpm-lock.yaml', Buffer.from('unexplained'));
  f.progress('02-04', 1, rev('3'), rev('4'), { 'pnpm-lock.yaml': 'second' });
  assert.throws(() => run(f, 'implementation', '02-05'), /overlapping/);
});
test('unrecorded live overlapping edit fails', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'first' });
  f.files.set('pnpm-lock.yaml', Buffer.from('unrecorded')); assert.throws(() => run(f, 'implementation', '02-04'), /drift/);
});
test('diff evidence tampering fails', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'first' }).diffSha256 = '0'.repeat(64);
  assert.throws(() => run(f, 'implementation', '02-04'), /diff mismatch/);
});
test('deleted observed file fails', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'first' });
  f.files.delete('pnpm-lock.yaml'); assert.throws(() => run(f, 'implementation', '02-04'), /drift/);
});
test('changed verifier fails', () => { const f = fixture(); f.files.set(CONTROLS[0], Buffer.from('bypass')); assert.throws(() => run(f), /verifier control/); });
test('ambiguous manifest blocks fail', () => assert.throws(() => parseManifest('```json\n{}\n```\n```json\n{}\n```'), /exactly one/));

test('committed observations cannot be rewritten or removed', () => {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'first' });
  f.io.head = rev('3'); f.batch.progress = [];
  assert.throws(() => run(f, 'implementation', '02-04'), /append/);
});
test('unknown task scope fails', () => {
  const f = fixture(true); f.progress('02-03', 3, f.review, rev('3'), { 'pnpm-lock.yaml': 'first' });
  assert.throws(() => run(f, 'implementation', '02-04'), /Unknown task/);
});


test('covered outbox schema deletion is accepted after attributed task review', () => {
  const f = fixture(true);
  f.progress('02-13', 1, f.review, rev('3'), { [OUTBOX]: null });
  assert.equal(run(f, 'implementation', '02-14').progress, 1);
});
test('pending batch rejects outbox deletion before approval', () => {
  const f = fixture(); f.files.delete(OUTBOX);
  assert.throws(() => run(f), /drift/);
});
test('unrecorded covered deletion still fails after approval', () => {
  const f = fixture(true); f.files.delete(OUTBOX);
  assert.throws(() => run(f, 'implementation', '02-13'), /drift/);
});
test('IdamBoxUser cannot be changed even through covered progress', () => {
  const f = fixture(true);
  f.progress('02-13', 1, f.review, rev('3'), { [NO_CHANGE[0]]: 'changed user schema' });
  assert.throws(() => run(f, 'implementation', '02-14'), /Unapproved progress/);
});
test('final evidence plan is included in pinned coverage and task progress', () => {
  const f = fixture(true);
  f.progress('02-18', 1, f.review, rev('3'), { 'packages/p18/package.json': 'evidence contract' });
  assert.equal(run(f, 'implementation', '02-18').progress, 1);
});

const NOTIFICATION = 'apps/backend/src/api/csrm-notification/routes/notifications.ts';
function merged() {
  const f = fixture(true); f.progress('02-03', 1, f.review, rev('3'), { 'pnpm-lock.yaml': 'first' });
  f.integration(rev('3'), rev('6'), rev('7'), { 'pnpm-lock.yaml': 'merged lock', [NOTIFICATION]: 'merged route' });
  return f;
}
test('reviewed default-branch merge re-anchors the surface files it brought in', () => {
  assert.equal(run(merged(), 'implementation', '02-04').progress, 1);
});
test('progress after a merge chains from the merged digest', () => {
  const f = merged(); f.progress('02-04', 1, rev('7'), rev('8'), { 'pnpm-lock.yaml': 'after merge' });
  assert.equal(run(f, 'implementation', '02-05').progress, 2);
});
test('progress after a merge cannot start from before it', () => {
  const f = merged(); f.progress('02-04', 1, rev('3'), rev('8'), { 'pnpm-lock.yaml': 'after merge' });
  f.io.ancestor = (a, b) => !(a === rev('7') && b === rev('3'));
  assert.throws(() => run(f, 'implementation', '02-05'), /ancestry/);
});
test('merge without an explicit review fails', () => {
  const f = merged(); f.batch.integrations[0].contractReview.decision = 'pending';
  f.save(rev('7')); f.snapshots.get(f.review).set(MANIFEST, f.files.get(MANIFEST));
  assert.throws(() => run(f, 'implementation', '02-04'), /integration review/);
});
test('merge resolution that differs from the merged branch fails', () => {
  const f = merged(); f.snapshots.get(rev('6')).set(NOTIFICATION, Buffer.from('resolved differently'));
  assert.throws(() => run(f, 'implementation', '02-04'), /Unexplained integration/);
});
test('a single-parent commit cannot be recorded as a merge', () => {
  const f = merged(); f.io.parents = () => [rev('3')];
  assert.throws(() => run(f, 'implementation', '02-04'), /Integration revision ancestry/);
});
test('a merge must name every surface file it changed', () => {
  const f = merged(); delete f.batch.integrations[0].files[NOTIFICATION];
  f.save(rev('7')); f.snapshots.get(f.review).set(MANIFEST, f.files.get(MANIFEST));
  assert.throws(() => run(f, 'implementation', '02-04'), /Integration diff/);
});
test('a merge cannot be added without renewed review', () => {
  const f = merged(); f.snapshots.get(f.review).set(MANIFEST, f.snapshots.get(rev('3')).get(MANIFEST));
  assert.throws(() => run(f, 'implementation', '02-04'), /Material contract/);
});
test('live edits after a merge still count as drift', () => {
  const f = merged(); f.files.set(NOTIFICATION, Buffer.from('unrecorded')); assert.throws(() => run(f, 'implementation', '02-04'), /drift/);
});
test('a reviewed correction after a merge re-anchors the files it fixes', () => {
  const f = merged(); f.correction(rev('7'), rev('9'), { [NOTIFICATION]: 'keycloak route', 'pnpm-lock.yaml': 'fixed lock' });
  assert.equal(run(f, 'implementation', '02-04').progress, 1);
  f.progress('02-04', 1, rev('9'), rev('b'), { 'pnpm-lock.yaml': 'after fix' });
  assert.equal(run(f, 'implementation', '02-05').progress, 2);
});
test('a correction cannot touch a surface file the merge did not bring in', () => {
  const f = merged(); f.correction(rev('7'), rev('9'), { 'apps/backend/src/api/other/routes/other.ts': 'new' });
  assert.throws(() => run(f, 'implementation', '02-04'), /Unapproved correction path/);
});
test('a correction cannot be a merge or skip review', () => {
  const f = merged(); f.correction(rev('7'), rev('9'), { [NOTIFICATION]: 'keycloak route' });
  f.io.parents = revision => revision === rev('9') ? [rev('7'), rev('6')] : [rev('3'), rev('6')];
  assert.throws(() => run(f, 'implementation', '02-04'), /Correction revision ancestry/);
  const g = merged(); g.correction(rev('7'), rev('9'), { [NOTIFICATION]: 'keycloak route' }).contractReview.operator = 'pending';
  g.save(rev('9')); g.snapshots.get(g.review).set(MANIFEST, g.files.get(MANIFEST));
  assert.throws(() => run(g, 'implementation', '02-04'), /correction review/);
});
test('a correction cannot change IdamBoxUser', () => {
  const f = merged(); f.correction(rev('7'), rev('9'), { [NO_CHANGE[0]]: 'changed user' });
  assert.throws(() => run(f, 'implementation', '02-04'), /Unapproved correction path/);
});
