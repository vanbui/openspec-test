import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareAudit } from './check-audit.mjs';

const id = 'GHSA-qw65-cvwx-89v3';
const advisory = (over = {}) => ({ github_advisory_id: id, module_name: 'fast-uri', severity: 'high', title: 'A title', ...over });
const report = (...list) => ({ advisories: Object.fromEntries(list.map((entry, index) => [index, entry])) });
const entry = { id, package: 'fast-uri', reason: 'Build only.' };

test('an accepted advisory passes and an unknown one does not', () => {
  assert.deepEqual(compareAudit(report(advisory()), [entry]), { unaccepted: [], stale: [] });
  assert.deepEqual(compareAudit(report(advisory()), []).unaccepted, [`high fast-uri ${id}: A title`]);
});

test('a lower severity never blocks and cannot keep an entry alive', () => {
  const result = compareAudit(report(advisory({ severity: 'moderate' })), [entry]);
  assert.deepEqual(result, { unaccepted: [], stale: [`fast-uri ${id}`] });
});

test('an entry covers only its own package', () => {
  const result = compareAudit(report(advisory({ module_name: 'other' })), [entry]);
  assert.equal(result.unaccepted.length, 1);
  assert.equal(result.stale.length, 1);
});

test('an advisory without an id blocks', () => {
  assert.equal(compareAudit(report(advisory({ github_advisory_id: undefined })), [entry]).unaccepted.length, 1);
});

test('a failed audit or a bad entry throws rather than passing', () => {
  assert.throws(() => compareAudit({ error: { code: 'ERR' } }, []), /no advisory list/);
  assert.throws(() => compareAudit(report(), [{ ...entry, reason: ' ' }]), /needs an advisory id/);
  assert.throws(() => compareAudit(report(), [{ ...entry, id: 'GHSA-*' }]), /needs an advisory id/);
  assert.throws(() => compareAudit(report(advisory()), [entry, entry]), /accepted twice/);
});
