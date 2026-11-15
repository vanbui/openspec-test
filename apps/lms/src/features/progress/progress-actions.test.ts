// @vitest-environment node
import { expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const read = vi.hoisted(() => vi.fn());
vi.mock('./progress-service', () => ({ createProgressService: () => ({ read }) }));
import { retryProgress } from './progress-actions';
it('validates every retry input before invoking the caller-authenticated service', async () => {
  for (const input of [{}, { section: 'foreign', query: {}, scope: 'a'.repeat(64) }, { section: 'trend', query: { studentId: 'foreign' }, scope: 'a'.repeat(64) }, { section: 'trend', query: {}, scope: 'bad' }]) expect(await retryProgress(input)).toEqual({ status: 'refused' });
  expect(read).not.toHaveBeenCalled();
  read.mockResolvedValue({ status: 'refused' });
  const query = { from: '2026-11-01' }; const scope = 'a'.repeat(64);
  expect(await retryProgress({ query, scope, section: 'trend' })).toEqual({ status: 'refused' }); expect(read).toHaveBeenCalledWith(query, 'trend', scope);
});
