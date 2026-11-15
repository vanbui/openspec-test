import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  verify, sha256, safePath, repositoryIO, PHASE, MANIFEST, RECORDS, CONTROLS, NO_CHANGE, PLANS, parseManifest, planPaths, taskPaths, canonical,
} from './verify-phase4-contract-batch.mjs';

const SHARED = 'apps/backend/src/index.ts';
const REGISTRAR = 'apps/backend/src/lms/register.ts';
const rev = digit => digit.repeat(40);
const schemaPath = index => `apps/backend/src/api/lms-p${index}/content-types/lms-p${index}/schema.json`;
const recordText = inventory => `# Proposal\ncsrm lms iam pending whole-batch approval\n${inventory}`;

// An in-memory repository: a clean baseline, sixteen pinned plans, seven records, two controls and the manifest.
function fixture(approved = false, { extraPaths = {} } = {}) {
  const baseline = rev('1'), review = rev('2');
  const initial = new Map(NO_CHANGE.map(path => [path, Buffer.from('retained platform contract')]));
  initial.set(SHARED, Buffer.from('boot wiring'));
  const files = new Map(initial), snapshots = new Map(), patches = new Map(), merges = new Map();
  const batch = { version: 1, batch: 'lms-phase4-04-01', baselineHead: baseline, baselineTree: rev('a'),
    initialWorkingTree: {}, reviewedRevision: 'PENDING_REVIEW_COMMIT', records: {}, controlDigests: {}, planDigests: {},
    coverage: {}, baselineFiles: Object.fromEntries(NO_CHANGE.map(path => [path, sha256(initial.get(path))])),
    approval: { operator: 'pending', date: 'pending', decision: 'pending', wholeBatch: false, recordDigestsConfirmed: 'pending' },
    progress: [], integrations: [] };
  let inventory = '';
  for (const plan of PLANS) {
    const index = Number(plan.slice(3));
    const paths = [schemaPath(index), SHARED, ...(index === 2 ? [REGISTRAR] : []), ...(extraPaths[plan] ?? [])];
    const text = `files_modified:\n${paths.map(path => `  - "${path}"`).join('\n')}\nautonomous: true\n`
      + `<task type="auto"><files>${paths.join(', ')}</files></task>\n<task type="checkpoint:decision" gate="blocking"><files>${paths.join(', ')}</files></task>`;
    files.set(`${PHASE}/${plan}-PLAN.md`, Buffer.from(text));
    initial.set(`${PHASE}/${plan}-PLAN.md`, Buffer.from(text));
    batch.planDigests[plan] = sha256(text);
    batch.coverage[plan] = Object.fromEntries(paths.map(path => [path, [RECORDS[index % RECORDS.length]]]));
    for (const path of paths) { batch.baselineFiles[path] = initial.has(path) ? sha256(initial.get(path)) : null; inventory += `\`${path}\`\n`; }
  }
  const operations = Array.from({ length: 47 }, (_, i) => ({ row: String(i + 1).padStart(2, '0'),
    method: 'GET', path: `/api/v1/lms/fixture-${i}`, operationId: `lms/fixture-${i}`,
    functionAPI: i < 43 ? `function.fixture.api.${i}` : null,
    role: [i < 43 ? 'Student' : i < 46 ? 'public' : 'admin'], scope: { resource: 'class', student: 'member-class' },
    projection: 'class', request: null, parameters: {}, query: { type: 'object', additionalProperties: false },
    response: { name: `Fixture${i}Response`, fields: ['documentId'] },
    security: i < 43 ? 'idamboxKeycloakBearer' : i < 46 ? 'public security: []' : 'admin session + admin::lms.enrolment.approve',
    ownerPlan: '04-02', routeFiles: [schemaPath(2)], httpTests: [SHARED] }));
  const sourceHandlers = Array.from({ length: 38 }, (_, i) => ({ path: `apps/web/src/app/api/fixture-${i}/route.ts`,
    rows: [String(i + 1).padStart(2, '0')], disposition: 'replaced', sha256: sha256(`source ${i}`) }));
  batch.operationCoverage = { operations, sourceHandlers };
  batch.operationCoverageDigest = sha256(canonical(batch.operationCoverage));
  for (const path of RECORDS) {
    const text = recordText(inventory) + (path === RECORDS[0] ? '\n```json\n' + JSON.stringify(batch.operationCoverage) + '\n```' : '');
    files.set(path, Buffer.from(text)); batch.records[path] = sha256(text);
  }
  for (const path of CONTROLS) { files.set(path, Buffer.from(`control ${path}`)); batch.controlDigests[path] = sha256(`control ${path}`); }
  snapshots.set(baseline, new Map(initial));
  const save = revision => {
    files.set(MANIFEST, Buffer.from('```json\n' + JSON.stringify(batch) + '\n```'));
    snapshots.set(revision, new Map(files));
  };
  // The reviewed commit holds the pending manifest, exactly as the real review commit will.
  save(review);
  if (approved) {
    batch.reviewedRevision = review;
    batch.approval = { operator: 'fixture-operator', date: '2026-11-04', decision: 'APPROVE', wholeBatch: true,
      recordDigestsConfirmed: { ...batch.records } };
  }
  const io = { head: rev('f'), read: path => files.get(path) ?? null,
    readAt: (revision, path) => snapshots.get(revision)?.get(path) ?? null,
    tree: () => rev('a'), ancestor: () => true, parents: revision => merges.get(revision) ?? [],
    changed: () => [...new Set([...files.keys(), ...initial.keys()])].filter(path =>
      (files.get(path)?.toString() ?? null) !== (initial.get(path)?.toString() ?? null)),
    diff: (parent, revision) => patches.get(revision) };
  const review_ = (bytes, operator = 'fixture-reviewer') => ({ operator, date: '2026-11-04', decision: 'compatible',
    acceptedBehavior: 'Reviewed the exact diff; it implements the approved record only.', diffSha256: sha256(bytes) });
  function progress(plan, task, parent, revision, changes, status = 'completed') {
    const before = new Map(snapshots.get(parent));
    for (const [path, text] of Object.entries(changes)) text === null ? files.delete(path) : files.set(path, Buffer.from(text));
    const bytes = Buffer.from(JSON.stringify(changes));
    patches.set(revision, { paths: Object.keys(changes), bytes });
    const event = { sequence: batch.progress.length + 1, plan, task, status, parent, revision,
      files: Object.fromEntries(Object.keys(changes).map(path => [path, {
        before: before.has(path) ? sha256(before.get(path)) : null,
        after: files.has(path) ? sha256(files.get(path)) : null }])), diffSha256: sha256(bytes), contractReview: review_(bytes) };
    batch.progress.push(event); save(revision); return event;
  }
  // A merge from the default branch: the merged branch carries exactly the merged bytes.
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
      contractReview: review_(bytes, 'fixture-operator') };
    batch.integrations.push(item);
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
      contractReview: review_(bytes, 'fixture-operator') };
    (batch.integrations.at(-1).corrections ??= []).push(item);
    save(revision); snapshots.get(review).set(MANIFEST, files.get(MANIFEST));
    return item;
  }
  // Re-record the manifest in the reviewed commit after a test edits immutable batch fields on purpose.
  const rereview = () => { save(review); };
  return { batch, io, files, snapshots, progress, review, save, rereview, integration, correction };
}
const run = (f, mode = 'pending', plan) => verify(f.batch, f.io, mode, plan);

// Pending mode
test('pending batch is structurally complete and authorizes nothing', () => {
  const result = run(fixture());
  assert.equal(result.status, 'pending approval; no implementation authorized');
  assert.equal(result.records, 7);
});
test('pending mode rejects even apparently complete synthetic approval', () => assert.throws(() => run(fixture(true)), /synthetic/));
test('pending mode rejects a partial approval', () => {
  const f = fixture(); f.batch.approval.operator = 'someone'; assert.throws(() => run(f), /synthetic or partial/);
});
test('pending mode rejects recorded progress', () => {
  const f = fixture(); f.batch.progress.push({ sequence: 1 }); assert.throws(() => run(f), /implementation progress/);
});
test('the batch identity and a clean initial working tree are required', () => {
  const f = fixture(); f.batch.batch = 'lms-phase2-02-01'; assert.throws(() => run(f), /Unknown batch/);
  const g = fixture(); g.batch.initialWorkingTree = { 'README.md': 'x' }; assert.throws(() => run(g), /clean initial working tree/);
  const h = fixture(); h.io.tree = () => rev('b'); assert.throws(() => run(h), /Baseline tree mismatch/);
});

// Approval fields
test('approval rejects the reviewed-revision placeholder independently of decision fields', () => {
  const f = fixture(true); f.batch.reviewedRevision = 'PENDING_REVIEW_COMMIT';
  assert.throws(() => run(f, 'approved'), /Reviewed revision pending; approval cannot pass/);
});
for (const field of ['operator', 'date', 'decision', 'wholeBatch', 'recordDigestsConfirmed']) {
  test(`approval rejects missing ${field}`, () => {
    const f = fixture(true); delete f.batch.approval[field]; assert.throws(() => run(f, 'approved'), /operator approval/);
  });
}
for (const operator of ['pending', 'Placeholder', 'unknown', '  ']) {
  test(`approval rejects placeholder operator ${JSON.stringify(operator)}`, () => {
    const f = fixture(true); f.batch.approval.operator = operator; assert.throws(() => run(f, 'approved'), /operator approval/);
  });
}
test('approval rejects an invalid calendar date', () => {
  const f = fixture(true); f.batch.approval.date = '2026-02-30'; assert.throws(() => run(f, 'approved'), /operator approval/);
});
test('approval rejects wholeBatch false', () => {
  const f = fixture(true); f.batch.approval.wholeBatch = false; assert.throws(() => run(f, 'approved'), /operator approval/);
});
test('approval rejects a decision other than APPROVE', () => {
  const f = fixture(true); f.batch.approval.decision = 'HOLD'; assert.throws(() => run(f, 'approved'), /operator approval/);
});
test('approval rejects confirmed digests that differ from the records', () => {
  const f = fixture(true); f.batch.approval.recordDigestsConfirmed[RECORDS[3]] = '0'.repeat(64);
  assert.throws(() => run(f, 'approved'), /operator approval/);
  const g = fixture(true); delete g.batch.approval.recordDigestsConfirmed[RECORDS[6]];
  assert.throws(() => run(g, 'approved'), /operator approval/);
});
test('complete attributed approval binds all seven committed records', () => {
  assert.deepEqual(run(fixture(true), 'approved'), { mode: 'approved', records: 7, status: 'approval verified; implementation tree not required to equal baseline' });
});

// Records
test('a missing record fails', () => { const f = fixture(); f.files.delete(RECORDS[0]); assert.throws(() => run(f), /Missing or changed record/); });
test('a changed record byte fails', () => {
  const f = fixture(); const bytes = Buffer.from(f.files.get(RECORDS[4])); bytes[bytes.length - 1] ^= 1;
  f.files.set(RECORDS[4], bytes); assert.throws(() => run(f), /Missing or changed record/);
});
test('an extra or missing record entry fails', () => {
  const f = fixture(); f.batch.records['docs/contract-gaps/lms-domain-extra.md'] = '0'.repeat(64); assert.throws(() => run(f), /exactly seven records/);
  const g = fixture(); delete g.batch.records[RECORDS[2]]; assert.throws(() => run(g), /exactly seven records/);
});
for (const word of ['csrm', 'lms', 'iam', 'pending whole-batch approval']) {
  test(`a record without ${word} fails even with a refreshed digest`, () => {
    const f = fixture(); const text = f.files.get(RECORDS[1]).toString().replaceAll(word, 'x');
    f.files.set(RECORDS[1], Buffer.from(text)); f.batch.records[RECORDS[1]] = sha256(text);
    assert.throws(() => run(f), /Incomplete record/);
  });
}

// Controls and plans
for (const control of CONTROLS) {
  test(`a changed verifier control fails: ${control}`, () => {
    const f = fixture(); f.files.set(control, Buffer.from('bypass')); assert.throws(() => run(f), /Changed verifier control/);
  });
}
test('a missing verifier control entry fails', () => {
  const f = fixture(); delete f.batch.controlDigests[CONTROLS[1]]; assert.throws(() => run(f), /Missing verifier controls/);
});
for (const plan of PLANS) {
  test(`a changed plan contract fails: ${plan}`, () => {
    const f = fixture(); f.files.set(`${PHASE}/${plan}-PLAN.md`, Buffer.from(`${f.files.get(`${PHASE}/${plan}-PLAN.md`)} `));
    assert.throws(() => run(f), /Changed plan contract/);
  });
}
test('a plan count other than sixteen fails', () => {
  const f = fixture(); f.batch.planDigests['04-18'] = '0'.repeat(64); assert.throws(() => run(f), /sixteen implementation plans/);
  const g = fixture(); delete g.batch.planDigests['04-17']; assert.throws(() => run(g), /sixteen implementation plans/);
  const h = fixture(); delete h.batch.coverage['04-09']; assert.throws(() => run(h), /Incomplete plan coverage/);
  const k = fixture(); k.batch.coverage['04-18'] = {}; assert.throws(() => run(k), /Incomplete plan coverage/);
  assert.equal(PLANS.length, 16); assert.equal(PLANS[0], '04-02'); assert.equal(PLANS.at(-1), '04-17');
});
test('a plan path missing from coverage fails', () => {
  const f = fixture(); delete f.batch.coverage['04-09'][SHARED]; assert.throws(() => run(f), /Incomplete affected paths/);
});
test('a coverage path not shown in backticks in its mapped record fails', () => {
  const f = fixture(); const record = f.batch.coverage['04-06'][schemaPath(6)][0];
  const text = f.files.get(record).toString().replace(`\`${schemaPath(6)}\``, schemaPath(6));
  f.files.set(record, Buffer.from(text)); f.batch.records[record] = sha256(text);
  assert.throws(() => run(f), /Uncovered path/);
});
test('a coverage entry naming no record, a duplicate record or an unknown record fails', () => {
  const f = fixture(); f.batch.coverage['04-04'][SHARED] = []; assert.throws(() => run(f), /Invalid record coverage/);
  const g = fixture(); g.batch.coverage['04-04'][SHARED] = [RECORDS[0], RECORDS[0]]; assert.throws(() => run(g), /Invalid record coverage/);
  const h = fixture(); h.batch.coverage['04-04'][SHARED] = ['docs/contract-gaps/other.md']; assert.throws(() => run(h), /Uncovered path/);
});
test('a no-change path cannot be listed as an affected path', () => {
  const f = fixture(false, { extraPaths: { '04-05': [NO_CHANGE[0]] } });
  assert.throws(() => run(f), /No-change path listed as affected/);
});

// Unsafe paths
for (const path of ['/etc/passwd', 'apps\\backend\\x.ts', '../outside.md', 'apps/../x.md', 'apps/./x.md', 'apps//x.md', '.git/config', 'apps/x/', '']) {
  test(`safePath refuses ${JSON.stringify(path)}`, () => assert.throws(() => safePath(path), /Unsafe repository path/));
}
test('safePath refuses non-string input', () => assert.throws(() => safePath(undefined), /Unsafe repository path/));
for (const path of ['/abs/schema.json', '../escape.json', 'apps/backend/./x.json', '.git/hooks/pre-commit', 'apps\\x.json']) {
  test(`an unsafe coverage path fails: ${path}`, () => {
    const f = fixture(false, { extraPaths: { '04-07': [path] } });
    for (const record of RECORDS) f.files.set(record, Buffer.from(`${f.files.get(record)}\`${path}\`\n`));
    for (const record of RECORDS) f.batch.records[record] = sha256(f.files.get(record));
    assert.throws(() => run(f), /Unsafe repository path/);
  });
}
function temporaryRoots() {
  const root = mkdtempSync(join(tmpdir(), 'phase4-verifier-root-'));
  const outside = mkdtempSync(join(tmpdir(), 'phase4-verifier-outside-'));
  writeFileSync(join(root, 'plain.md'), 'plain');
  writeFileSync(join(outside, 'secret.md'), 'secret');
  return { root, outside, cleanup: () => { rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); } };
}
test('repositoryIO refuses a non-file and a linked directory escaping the root', () => {
  const { root, outside, cleanup } = temporaryRoots();
  try {
    mkdirSync(join(root, 'folder'));
    const io = repositoryIO(root);
    assert.equal(io.read('plain.md').toString(), 'plain');
    assert.equal(io.read('absent.md'), null);
    assert.throws(() => io.read('folder'), /Refusing external\/symbolic input/);
    assert.throws(() => io.read('../outside.md'), /Unsafe repository path/);
    // A directory junction needs no privilege on Windows and is a directory symbolic link elsewhere.
    symlinkSync(outside, join(root, 'linked'), 'junction');
    assert.throws(() => io.read('linked/secret.md'), /Refusing external\/symbolic input/);
  } finally { cleanup(); }
});
test('repositoryIO refuses a symbolic link file', t => {
  const { root, outside, cleanup } = temporaryRoots();
  try {
    for (const [target, link] of [[join(root, 'plain.md'), 'inside-link.md'], [join(outside, 'secret.md'), 'outside-link.md']]) {
      try { symlinkSync(target, join(root, link), 'file'); } catch (error) {
        if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
        t.skip('the operating system refused symbolic link creation without privilege');
        return;
      }
      assert.throws(() => repositoryIO(root).read(link), /Refusing external\/symbolic input/);
    }
  } finally { cleanup(); }
});

// Material amendments and review binding
test('a material amendment cannot be blessed by refreshing live digests', () => {
  const f = fixture(true); const text = `${f.files.get(RECORDS[0])}\namended contract`;
  f.files.set(RECORDS[0], Buffer.from(text)); f.batch.records[RECORDS[0]] = sha256(text);
  f.batch.approval.recordDigestsConfirmed = { ...f.batch.records };
  assert.throws(() => run(f, 'approved'), /Material contract/);
});
test('an amended plan digest or coverage map is a material amendment', () => {
  const f = fixture(true); f.batch.baselineFiles[SHARED] = sha256('other'); assert.throws(() => run(f, 'approved'), /Baseline file mismatch/);
  const g = fixture(true); const text = `${g.files.get(`${PHASE}/04-10-PLAN.md`)}\n`;
  g.files.set(`${PHASE}/04-10-PLAN.md`, Buffer.from(text)); g.batch.planDigests['04-10'] = sha256(text);
  assert.throws(() => run(g, 'approved'), /Material contract/);
});
test('reviewed bytes must actually match', () => {
  const f = fixture(true); f.snapshots.get(f.review).set(RECORDS[0], Buffer.from('other'));
  assert.throws(() => run(f, 'approved'), /Reviewed bytes/);
  const g = fixture(true); g.snapshots.get(g.review).set(CONTROLS[0], Buffer.from('other'));
  assert.throws(() => run(g, 'approved'), /Reviewed bytes/);
});
test('the reviewed revision must be in the current ancestry', () => {
  const f = fixture(true); f.io.ancestor = () => false; assert.throws(() => run(f, 'approved'), /ancestry/);
});
test('baseline tampering fails', () => {
  const f = fixture(); f.batch.baselineFiles[NO_CHANGE[0]] = null; assert.throws(() => run(f), /Baseline file mismatch/);
  const g = fixture(); delete g.batch.baselineFiles[NO_CHANGE[8]]; assert.throws(() => run(g), /Incomplete baseline files/);
});
test('ambiguous or malformed manifest blocks fail without echoing content', () => {
  assert.throws(() => parseManifest('```json\n{}\n```\n```json\n{}\n```'), /exactly one/);
  assert.throws(() => parseManifest('```json\n{"secret": tok\n```'), error => error.message === 'Invalid manifest JSON');
});

// NO_CHANGE
for (const path of NO_CHANGE) {
  test(`pending mode refuses an edit to ${path}`, () => {
    const f = fixture(); f.files.set(path, Buffer.from('changed')); assert.throws(() => run(f), /drift/);
  });
  test(`approved progress cannot change ${path}`, () => {
    const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [path]: 'changed' });
    assert.throws(() => run(f, 'implementation', '04-03'), /Unapproved progress path/);
  });
}
test('NO_CHANGE covers the six platform schemas, historical Phase 3 bytes and both CSRM catalogue copies', () => {
  assert.equal(NO_CHANGE.length, 19);
  for (const name of ['idambox-user', 'application', 'role', 'function', 'function-api', 'idambox-job']) {
    assert.ok(NO_CHANGE.includes(`apps/backend/src/api/${name}/content-types/${name}/schema.json`), name);
  }
  assert.ok(NO_CHANGE.includes('docs/contract-gaps/lms-domain-model-approval.md'));
  assert.ok(!NO_CHANGE.includes('docs/references/specification.json'));
  assert.ok(NO_CHANGE.includes('docs/references/idambox-csrm-role-function-api-catalogue.json'));
  assert.ok(NO_CHANGE.includes('apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json'));
});

// Progress
test('authorized 04-02 edits are accepted before 04-03', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [schemaPath(2)]: 'reference schema' });
  assert.equal(run(f, 'implementation', '04-03').progress, 1);
});
test('implementation mode refuses an unknown plan', () => {
  assert.throws(() => run(fixture(true), 'implementation', '04-01'), /Unknown implementation plan/);
  assert.throws(() => run(fixture(true), 'implementation', '04-18'), /Unknown implementation plan/);
});
test('progress is task-scoped: a plan path outside the task files list fails', () => {
  const f = fixture(true, { extraPaths: {} });
  const text = f.files.get(`${PHASE}/04-02-PLAN.md`).toString().replace(`<files>${schemaPath(2)}, ${SHARED}, ${REGISTRAR}</files>`, `<files>${schemaPath(2)}</files>`);
  assert.notEqual(text, f.files.get(`${PHASE}/04-02-PLAN.md`).toString());
  // Rewrite the pinned plan everywhere so only the task scope differs.
  f.files.set(`${PHASE}/04-02-PLAN.md`, Buffer.from(text)); f.batch.planDigests['04-02'] = sha256(text);
  f.snapshots.get(rev('1')).set(`${PHASE}/04-02-PLAN.md`, Buffer.from(text)); f.rereview();
  f.progress('04-02', 1, f.review, rev('3'), { [REGISTRAR]: 'registrar' });
  assert.throws(() => run(f, 'implementation', '04-03'), /Unapproved progress path/);
});
function amendedAfterProgress(progressBase) {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [schemaPath(2)]: 'reference schema' });
  if (progressBase) f.batch.progressBase = progressBase;
  f.batch.reviewedRevision = rev('5'); f.save(rev('5'));
  // The re-review commit follows the existing observation, so the observation predates it.
  f.io.ancestor = (a, b) => !(a === rev('5') && b === f.review);
  return f;
}
test('an approved amendment after progress needs the earlier reviewed revision as progress base', () => {
  assert.throws(() => run(amendedAfterProgress(), 'implementation', '04-03'), /ancestry/);
  assert.equal(run(amendedAfterProgress(rev('2')), 'implementation', '04-03').progress, 1);
});
test('a progress base outside the baseline-to-review range fails', () => {
  const f = amendedAfterProgress(rev('2'));
  f.io.ancestor = (a, b) => !(a === rev('2') && b === rev('5')) && !(a === rev('5') && b === f.review);
  assert.throws(() => run(f, 'implementation', '04-03'), /progress base/);
});
test('a legitimate later serial overlap uses the observed post-task digest', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'first wiring' });
  f.progress('04-03', 1, rev('3'), rev('4'), { [SHARED]: 'second wiring' });
  assert.equal(run(f, 'implementation', '04-04').progress, 2);
});
test('an in-progress observation is accepted only as the final serial entry', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'first' }, 'in-progress');
  assert.equal(run(f, 'implementation', '04-03').progress, 1);
  f.progress('04-03', 1, rev('3'), rev('4'), { [SHARED]: 'second' });
  assert.throws(() => run(f, 'implementation', '04-04'), /Nonserial/);
});
test('progress out of plan order fails', () => {
  const f = fixture(true); f.progress('04-04', 1, f.review, rev('3'), { [SHARED]: 'later plan first' });
  f.progress('04-03', 1, rev('3'), rev('4'), { [SHARED]: 'earlier plan second' });
  assert.throws(() => run(f, 'implementation', '04-05'), /Nonserial/);
});
test('progress of a later plan refuses an earlier implementation check', () => {
  const f = fixture(true); f.progress('04-05', 1, f.review, rev('3'), { [SHARED]: 'later' });
  assert.throws(() => run(f, 'implementation', '04-04'), /later plan/);
});
test('approved mode deliberately does not require the restored implementation tree', () => {
  const f = fixture(true); f.files.set(SHARED, Buffer.from('implementation')); assert.equal(run(f, 'approved').records, 7);
});
test('path membership without behaviour review fails', () => {
  const f = fixture(true); const event = f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'changed contract' });
  event.contractReview.decision = 'pending'; assert.throws(() => run(f, 'implementation', '04-03'), /behavior review/);
});
for (const [name, edit] of [
  ['an unattributed operator', review => { review.operator = 'placeholder'; }],
  ['an invalid date', review => { review.date = '2026-13-01'; }],
  ['a short accepted behaviour', review => { review.acceptedBehavior = 'looks fine'; }],
  ['a different diff digest', review => { review.diffSha256 = '0'.repeat(64); }],
]) {
  test(`behaviour review with ${name} fails`, () => {
    const f = fixture(true); edit(f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'changed' }).contractReview);
    assert.throws(() => run(f, 'implementation', '04-03'), /behavior review/);
  });
}
test('unrelated changed paths on the contract surface fail', () => {
  for (const path of ['apps/backend/src/lms/unrelated.ts', 'apps/backend/src/policies/other.ts', 'docker/keycloak/import/other.json',
    'apps/backend/types/generated/other.d.ts', 'docs/references/other.md', 'apps/backend/package.json', 'pnpm-lock.yaml']) {
    const f = fixture(true); f.files.set(path, Buffer.from('oops'));
    assert.throws(() => run(f, 'implementation', '04-02'), /drift/, path);
  }
});
test('changes off the contract surface do not invalidate the batch', () => {
  const f = fixture(); f.files.set('LICENSE', Buffer.from('licence')); f.files.set('apps/csrm/app/page.tsx', Buffer.from('merged'));
  f.files.set(`${PHASE}/04-01-SUMMARY.md`, Buffer.from('summary')); f.files.set('.planning/workstreams/lms/STATE.md', Buffer.from('state'));
  assert.equal(run(f).status, 'pending approval; no implementation authorized');
});
test('progress cannot authorize an unrelated path', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { 'unrelated.txt': 'oops' });
  assert.throws(() => run(f, 'implementation', '04-03'), /Unapproved progress/);
});
test('an unexplained overlap between tasks fails', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'first' });
  f.snapshots.get(rev('3')).set(SHARED, Buffer.from('unexplained'));
  f.progress('04-03', 1, rev('3'), rev('4'), { [SHARED]: 'second' });
  assert.throws(() => run(f, 'implementation', '04-04'), /overlapping/);
});
test('an unrecorded live overlapping edit fails', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'first' });
  f.files.set(SHARED, Buffer.from('unrecorded')); assert.throws(() => run(f, 'implementation', '04-03'), /drift/);
});
test('diff evidence tampering fails', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'first' }).diffSha256 = '0'.repeat(64);
  assert.throws(() => run(f, 'implementation', '04-03'), /diff mismatch/);
});
test('a deleted observed file fails', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'first' });
  f.files.delete(SHARED); assert.throws(() => run(f, 'implementation', '04-03'), /drift/);
});
test('committed observations cannot be rewritten or removed', () => {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'first' });
  f.io.head = rev('3'); f.batch.progress = [];
  assert.throws(() => run(f, 'implementation', '04-03'), /append/);
});
test('an unknown task scope fails', () => {
  const f = fixture(true); f.progress('04-02', 3, f.review, rev('3'), { [SHARED]: 'first' });
  assert.throws(() => run(f, 'implementation', '04-03'), /Unknown task/);
});
test('the final evidence plans are pinned and usable', () => {
  const f = fixture(true); f.progress('04-17', 1, f.review, rev('3'), { [schemaPath(17)]: 'evidence' });
  assert.equal(run(f, 'implementation', '04-17').progress, 1);
});

// Reviewed default-branch integrations
const NOTIFICATION = 'apps/backend/src/api/csrm-notification/routes/notifications.ts';
function merged() {
  const f = fixture(true); f.progress('04-02', 1, f.review, rev('3'), { [SHARED]: 'first' });
  f.integration(rev('3'), rev('6'), rev('7'), { [SHARED]: 'merged wiring', [NOTIFICATION]: 'merged route' });
  return f;
}
test('a reviewed default-branch merge re-anchors the surface files it brought in', () => {
  assert.equal(run(merged(), 'implementation', '04-03').progress, 1);
});
test('even a reviewed merge cannot change a protected no-change file', () => {
  const f = fixture(true);
  f.integration(f.review, rev('6'), rev('7'), { [NO_CHANGE[6]]: 'merged specification' });
  assert.throws(() => run(f, 'implementation', '04-02'), /Protected no-change/);
});
test('progress after a merge chains from the merged digest', () => {
  const f = merged(); f.progress('04-03', 1, rev('7'), rev('8'), { [SHARED]: 'after merge' });
  assert.equal(run(f, 'implementation', '04-04').progress, 2);
});
test('progress after a merge cannot start from before it', () => {
  const f = merged(); f.progress('04-03', 1, rev('3'), rev('8'), { [SHARED]: 'after merge' });
  f.io.ancestor = (a, b) => !(a === rev('7') && b === rev('3'));
  assert.throws(() => run(f, 'implementation', '04-04'), /ancestry/);
});
test('a merge without an explicit review fails', () => {
  const f = merged(); f.batch.integrations[0].contractReview.decision = 'pending';
  f.save(rev('7')); f.snapshots.get(f.review).set(MANIFEST, f.files.get(MANIFEST));
  assert.throws(() => run(f, 'implementation', '04-03'), /integration review/);
});
test('a merge resolution that differs from the merged branch fails', () => {
  const f = merged(); f.snapshots.get(rev('6')).set(NOTIFICATION, Buffer.from('resolved differently'));
  assert.throws(() => run(f, 'implementation', '04-03'), /Unexplained integration/);
});
test('a single-parent commit cannot be recorded as a merge', () => {
  const f = merged(); f.io.parents = () => [rev('3')];
  assert.throws(() => run(f, 'implementation', '04-03'), /Integration revision ancestry/);
});
test('a merge must name every surface file it changed', () => {
  const f = merged(); delete f.batch.integrations[0].files[NOTIFICATION];
  f.save(rev('7')); f.snapshots.get(f.review).set(MANIFEST, f.files.get(MANIFEST));
  assert.throws(() => run(f, 'implementation', '04-03'), /Integration diff/);
});
test('a merge cannot be added without renewed review', () => {
  const f = merged(); f.snapshots.get(f.review).set(MANIFEST, f.snapshots.get(rev('3')).get(MANIFEST));
  assert.throws(() => run(f, 'implementation', '04-03'), /Material contract/);
});
test('live edits after a merge still count as drift', () => {
  const f = merged(); f.files.set(NOTIFICATION, Buffer.from('unrecorded')); assert.throws(() => run(f, 'implementation', '04-03'), /drift/);
});
test('a reviewed correction after a merge re-anchors the files it fixes', () => {
  const f = merged(); f.correction(rev('7'), rev('9'), { [NOTIFICATION]: 'corrected route', [SHARED]: 'fixed wiring' });
  assert.equal(run(f, 'implementation', '04-03').progress, 1);
  f.progress('04-03', 1, rev('9'), rev('b'), { [SHARED]: 'after fix' });
  assert.equal(run(f, 'implementation', '04-04').progress, 2);
});
test('a correction cannot touch a surface file the merge did not bring in', () => {
  const f = merged(); f.correction(rev('7'), rev('9'), { 'apps/backend/src/api/other/routes/other.ts': 'new' });
  assert.throws(() => run(f, 'implementation', '04-03'), /Unapproved correction path/);
});
test('a correction cannot be a merge or skip review', () => {
  const f = merged(); f.correction(rev('7'), rev('9'), { [NOTIFICATION]: 'corrected route' });
  f.io.parents = revision => revision === rev('9') ? [rev('7'), rev('6')] : [rev('3'), rev('6')];
  assert.throws(() => run(f, 'implementation', '04-03'), /Correction revision ancestry/);
  const g = merged(); g.correction(rev('7'), rev('9'), { [NOTIFICATION]: 'corrected route' }).contractReview.operator = 'pending';
  g.save(rev('9')); g.snapshots.get(g.review).set(MANIFEST, g.files.get(MANIFEST));
  assert.throws(() => run(g, 'implementation', '04-03'), /correction review/);
});
test('a correction cannot change a no-change platform file', () => {
  const f = merged(); f.correction(rev('7'), rev('9'), { [NO_CHANGE[0]]: 'changed user' });
  assert.throws(() => run(f, 'implementation', '04-03'), /Unapproved correction path/);
});

// Plan inventory parsing
test('plan inventories parse like the Phase 2 verifier', () => {
  const text = 'files_modified:\n  - "a/b.ts"\n  - "c/d.json"\nautonomous: false\n<task type="auto"><files>a/b.ts, c/d.json</files></task>\n<task type="checkpoint:decision" gate="blocking"><files>c/d.json</files></task>';
  assert.deepEqual(planPaths(text), ['a/b.ts', 'c/d.json']);
  assert.deepEqual(taskPaths(text, 2), ['c/d.json']);
  assert.throws(() => taskPaths(text, 3), /Unknown task/);
  assert.throws(() => planPaths('no inventory'), /Missing plan file inventory/);
});


for (const mode of ['approved', 'implementation']) test(`pending denies ${mode} before any effects`, () => {
  const f = fixture();
  const before = [...f.files].map(([p, b]) => [p, sha256(b)]);
  assert.throws(() => run(f, mode, '04-02'), /Reviewed revision pending/);
  assert.deepEqual([...f.files].map(([p, b]) => [p, sha256(b)]), before);
});
for (const section of ['operations', 'sourceHandlers']) test(`coverage refuses missing ${section}`, () => {
  const f = fixture(); delete f.batch.operationCoverage[section];
  assert.throws(() => run(f), /coverage/);
});
for (const field of ['method', 'path', 'operationId', 'functionAPI', 'role', 'scope', 'projection', 'request', 'parameters', 'query', 'response', 'security', 'ownerPlan', 'routeFiles', 'httpTests']) {
  test(`operation coverage binds ${field} exactly`, () => {
    const f = fixture(); f.batch.operationCoverage.operations[1][field] = 'changed';
    assert.throws(() => run(f), /coverage/);
  });
}
test('coverage deletion cannot be hidden by refreshing only manifest digest', () => {
  const f = fixture(); f.batch.operationCoverage.operations.pop();
  f.batch.operationCoverageDigest = sha256(canonical(f.batch.operationCoverage));
  assert.throws(() => run(f), /coverage/);
});
test('coverage and record edits still require renewed approval', () => {
  const f = fixture(true);
  f.batch.operationCoverage.operations[0].projection = 'other';
  f.batch.operationCoverageDigest = sha256(canonical(f.batch.operationCoverage));
  const text = f.files.get(RECORDS[0]).toString().replace(/```json\n[\s\S]*?\n```/, '```json\n' + JSON.stringify(f.batch.operationCoverage) + '\n```');
  f.files.set(RECORDS[0], Buffer.from(text)); f.batch.records[RECORDS[0]] = sha256(text);
  f.batch.approval.recordDigestsConfirmed = { ...f.batch.records };
  assert.throws(() => run(f, 'approved'), /Material contract/);
});
test('duplicate operation ids and source handlers fail even when repinned', () => {
  for (const section of ['operations', 'sourceHandlers']) {
    const f = fixture(); f.batch.operationCoverage[section][1] = f.batch.operationCoverage[section][0];
    f.batch.operationCoverageDigest = sha256(canonical(f.batch.operationCoverage));
    const text = f.files.get(RECORDS[0]).toString().replace(/```json\n[\s\S]*?\n```/, '```json\n' + JSON.stringify(f.batch.operationCoverage) + '\n```');
    f.files.set(RECORDS[0], Buffer.from(text)); f.batch.records[RECORDS[0]] = sha256(text);
    assert.throws(() => run(f), /coverage/);
  }
});
test('disposable repository tree verifies exact bytes and refusal has no filesystem effects', () => {
  const { root, cleanup } = temporaryRoots();
  try {
    const f = fixture();
    for (const [path, bytes] of f.files) {
      const target = join(root, path); mkdirSync(join(target, '..'), { recursive: true }); writeFileSync(target, bytes);
    }
    f.io.read = repositoryIO(root).read;
    assert.match(run(f).status, /no implementation authorized/);
    const before = [...f.files.keys()].map(p => sha256(f.io.read(p)));
    assert.throws(() => run(f, 'implementation', '04-02'), /Reviewed revision pending/);
    assert.deepEqual([...f.files.keys()].map(p => sha256(f.io.read(p))), before);
    writeFileSync(join(root, RECORDS[1]), 'unauthorized change');
    assert.throws(() => run(f), /changed record/);
  } finally { cleanup(); }
});


test('schema coverage is exact-byte bound', () => {
  const f = fixture(); f.batch.operationCoverage.schemas = { Changed: { type: 'string' } };
  assert.throws(() => run(f), /coverage digest/);
});
test('source handler hashes and row dispositions are exact-byte bound', () => {
  for (const field of ['sha256', 'path', 'rows', 'disposition']) {
    const f = fixture(); f.batch.operationCoverage.sourceHandlers[0][field] = 'changed';
    assert.throws(() => run(f), /coverage/);
  }
});
