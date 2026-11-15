import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { MODEL, PHASE, MANIFEST, REQUIRED, accepted, audit, report, repositoryIO, safePath } from './verify-phase2-evidence.mjs';

// Read the committed fixture once. Negative cases below are isolated in-memory
// mutations; they do not create files, run other suites or invoke any runtime.
const repo = repositoryIO(fileURLToPath(new URL('../../', import.meta.url)));
const committed = new Map(Object.keys(MODEL.sources).map(path => [path, repo.readAt(MODEL.revision, path)]));
const user = 'apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json';
committed.set(user, repo.readAt(MODEL.revision, user));
for (let i = 3; i <= 18; i++) {
  const path = `${PHASE}/02-${String(i).padStart(2, '0')}-PLAN.md`;
  committed.set(path, repo.readAt(MODEL.revision, path));
}
const inventory = repo.inventory(MODEL.revision, MODEL.inventoryPaths);
const trees = new Map([[MODEL.revision, MODEL.tree], ...MODEL.measurements.map(m => [m.revision, m.tree])]);
const clone = () => structuredClone(MODEL);
function fixture() {
  const files = new Map(committed);
  const io = { head: MODEL.revision, readAt: (_, path) => { safePath(path); return files.get(path) ?? null; },
    inventory: () => inventory, tree: revision => trees.get(revision), ancestor: () => true,
    resolve: ref => MODEL.measurements.find(m => m.ref === ref)?.revision };
  return { files, io, model: clone() };
}
const failures = f => report(audit(f.model, f.io));

test('complete committed snapshot has no blocking item and lists the operator-accepted exceptions', () => {
  const rows = audit(MODEL, fixture().io);
  assert.equal(rows.length, 35);
  assert.deepEqual(report(rows), []);
  assert.equal(rows.find(r => r.id === 'P2-12').status, 'ACCEPTED');
  assert.deepEqual(accepted(rows).map(line => line.split(' ')[0]).sort(), ['P2-12', 'P2-14', 'P2-23', 'PKG-04']);
  assert.ok(accepted(rows).every(line => /\(accepted by vanbui, \d{4}-\d{2}-\d{2}\)$/.test(line)));
  assert.equal(rows.find(r => r.id === 'P2-18').status, 'RECORDED');
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  assert.ok(REQUIRED.every(id => rows.some(row => row.id === id)));
});

test('all missing summaries fail closed independently', () => {
  for (let i = 1; i <= 17; i++) {
    const f = fixture();
    const path = `${PHASE}/02-${String(i).padStart(2, '0')}-SUMMARY.md`;
    f.files.delete(path);
    assert.ok(failures(f).some(line => line.startsWith(`SOURCE:${path} FAILED:`)));
  }
});

test('changed prose claiming an unperformed runtime pass cannot clear a gate', () => {
  const f = fixture();
  f.files.set(`${PHASE}/02-14-SUMMARY.md`, Buffer.from('All runtimes passed; reset complete.'));
  assert.ok(failures(f).some(line => line.includes('02-14-SUMMARY.md FAILED:')));
  assert.ok(failures(f).length > 0, 'a rewritten summary blocks the audit');
});

test('an accepted exception needs a named operator and date, and never counts as blocking-free proof', () => {
  for (const change of [{ acceptedBy: undefined }, { acceptedBy: 'lms orchestrator session' }, { acceptedOn: 'pending' }]) {
    const f = fixture();
    Object.assign(f.model.items.find(item => item.id === 'P2-12'), change);
    const rows = audit(f.model, f.io);
    assert.equal(rows.find(r => r.id === 'P2-12').status, 'FAILED');
    assert.ok(report(rows).some(line => line.startsWith('P2-12 FAILED:')));
  }
  assert.ok(!report(audit(MODEL, fixture().io)).some(line => line.includes('ACCEPTED')));
});

test('missing or altered artifact inventory refuses evidence including images and performance JSON', () => {
  for (const replacement of ['', `${inventory}\n100644 blob ${'0'.repeat(40)}\tpackages/new.ts`]) {
    const f = fixture(); f.io.inventory = () => replacement;
    assert.ok(failures(f).some(line => line.startsWith('SURFACE FAILED:')));
  }
});

test('invalid ancestry, missing measured revision and mismatched measured tree are refused', () => {
  const f = fixture(); f.io.ancestor = () => false;
  assert.ok(failures(f).some(line => line.startsWith('MODEL FAILED:')));
  const g = fixture(); g.io.resolve = () => '0'.repeat(40);
  assert.ok(failures(g).some(line => line.startsWith('REV:')));
  const h = fixture(); h.io.tree = rev => rev === MODEL.revision ? MODEL.tree : '0'.repeat(40);
  assert.ok(failures(h).some(line => line.startsWith('REV:')));
});

test('empty, duplicate, incomplete and unknown model declarations refuse', () => {
  const mutations = [m => { m.version = 2; }, m => { m.items = []; },
    m => { m.items.push(m.items[0]); }, m => { m.sources = {}; },
    m => { m.measurements = []; }, m => { m.inventoryPaths = []; }];
  for (const mutate of mutations) {
    const f = fixture(); mutate(f.model);
    assert.ok(failures(f).some(line => line.startsWith('MODEL FAILED:')));
  }
});

test('unknown status, empty reason and absent source mapping never pass', () => {
  for (const change of [{ status: 'PASS' }, { reason: '' }, { sources: [] }, { sources: ['missing.md'] }]) {
    const f = fixture(); Object.assign(f.model.items[0], change);
    assert.ok(failures(f).some(line => line.startsWith('PKG-01 FAILED:')));
  }
});

test('approval and covered deletion are required and IdamBoxUser cannot drift', () => {
  const f = fixture();
  const text = f.files.get(MANIFEST).toString();
  f.files.set(MANIFEST, Buffer.from(text.replace('"wholeBatch": true', '"wholeBatch": false')));
  assert.ok(failures(f).some(line => line.startsWith('CONTRACT FAILED:')));
  const g = fixture(); g.files.set(user, Buffer.from('{}'));
  assert.ok(failures(g).some(line => line.startsWith('CONTRACT FAILED:')));
  const h = fixture(); h.files.set('apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json', Buffer.from('{}'));
  assert.ok(failures(h).some(line => line.startsWith('CONTRACT FAILED:')));
});

test('all four immutable records and seven amendments are pinned', () => {
  const names = ['jobs', 'keycloak-transition', 'web-packages', 'delivery',
    ...Array.from({ length: 7 }, (_, i) => `packages-amendment-${i + 1}`)];
  for (const name of names) {
    const f = fixture(); const path = `docs/contract-gaps/lms-platform-${name}.md`;
    assert.ok(Object.hasOwn(f.model.sources, path));
    f.files.set(path, Buffer.from('changed'));
    assert.ok(failures(f).some(line => line.startsWith(`SOURCE:${path} FAILED:`)));
  }
});

test('no environment contents, traversal, absolute paths or git internals can be read', () => {
  const unsafe = ['.env', '.ENV.local', 'apps/backend/.env.example', '../file', '/file',
    'C:/file', 'a\\b', '.git/config', 'a/../b', 'a//b', 'a\0b'];
  const calls = [];
  const io = repositoryIO('.', (command, args) => {
    calls.push({ command, args });
    if (args[0] === 'rev-parse') return Buffer.from(MODEL.revision);
    throw new Error('Unexpected git request');
  });
  for (const path of unsafe) assert.throws(() => io.readAt(MODEL.revision, path));
  assert.equal(calls.length, 1); // head metadata only; no attempted read
});

test('adapter ignores working tree and refuses symlink, tree and submodule inputs', () => {
  for (const mode of ['120000 blob', '040000 tree', '160000 commit']) {
    const calls = [];
    const io = repositoryIO('.', (command, args) => {
      calls.push([command, ...args]);
      if (args[0] === 'rev-parse') return Buffer.from(MODEL.revision);
      if (args[0] === 'ls-tree') return Buffer.from(`${mode} ${'a'.repeat(40)}\tfile.md\0`);
      throw new Error('Blob contents must not be read');
    });
    assert.throws(() => io.readAt(MODEL.revision, 'file.md'));
    assert.equal(calls.length, 2);
    assert.ok(calls.every(([command]) => command === 'git'));
  }
});

test('errors and output cannot echo file contents or git stderr', () => {
  const f = fixture(); f.io.readAt = () => { throw new Error('PRIVATE_SENTINEL'); };
  const lines = failures(f);
  assert.ok(lines.length > 0);
  assert.ok(lines.every(line => !line.includes('PRIVATE_SENTINEL')));
  assert.ok(lines.every(line => /^(?:SOURCE:|CONTRACT |PKG-|P2-|PACKAGE-BUILDS |RUNTIME-PROVENANCE )/.test(line)));
});

test('report emits only failed/pending item ids and reasons; recorded results remain silent', () => {
  assert.deepEqual(report([{ id: 'A', status: 'RECORDED', reason: 'present' },
    { id: 'B', status: 'PENDING', reason: 'missing run' }, { id: 'C', status: 'FAILED', reason: 'failed run' }]),
  ['B PENDING: missing run', 'C FAILED: failed run']);
  assert.deepEqual(report([]), []);
});
