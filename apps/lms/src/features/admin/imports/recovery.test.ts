import { beforeEach, expect, it, vi } from 'vitest';
import { clearPendingCommit, commitRecoveryMessage, readPendingCommit, savePendingCommit, type PendingCommit } from './recovery';
import { previewId } from './test-data';
const pending: PendingCommit = { input: { previewId, expectedUpdatedAt: '2026-12-11T01:00:00.000Z', digest: 'b'.repeat(64), requestId: '11111111-1111-4111-8111-111111111111', confirmed: true, consentEvidence: false }, review: { kind: 'STUDENTS', creates: 1 } };
beforeEach(() => { sessionStorage.clear(); vi.restoreAllMocks(); });
it('persists only the fixed commit envelope and non-personal review metadata', () => {
  expect(savePendingCommit(pending)).toBe(true);
  expect(readPendingCommit()).toEqual(pending);
  expect(savePendingCommit({ ...pending, rows: [] } as PendingCommit)).toBe(false);
  expect(readPendingCommit()).toEqual(pending);
  clearPendingCommit('another-request'); expect(readPendingCommit()).toEqual(pending);
  clearPendingCommit(pending.input.requestId); expect(readPendingCommit()).toBeUndefined();
});
it('fails closed on unavailable or damaged recovery storage', () => {
  sessionStorage.setItem('lms:pending-import-commit', '{'); expect(readPendingCommit()).toBeUndefined();
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('unavailable'); });
  expect(savePendingCommit(pending)).toBe(false);
});
it('keeps unknown copy free of a rollback claim and distinguishes stale, expiry and replay conflict', () => {
  expect(commitRecoveryMessage({ status: 'uncertain' })).not.toContain('No records were created');
  expect(commitRecoveryMessage({ status: 'stale' })).toContain('Upload the CSV again');
  expect(commitRecoveryMessage({ status: 'preview-expired' })).toContain('This preview has expired.');
  expect(commitRecoveryMessage({ status: 'conflict' })).toContain('different import details');
});
it('refuses to overwrite an unresolved request with a new identity or changed digest', () => {
  expect(savePendingCommit(pending)).toBe(true);
  expect(savePendingCommit({ ...pending, input: { ...pending.input, digest: 'c'.repeat(64) } })).toBe(false);
  expect(savePendingCommit({ ...pending, input: { ...pending.input, requestId: '22222222-2222-4222-8222-222222222222' } })).toBe(false);
  expect(readPendingCommit()).toEqual(pending);
});
