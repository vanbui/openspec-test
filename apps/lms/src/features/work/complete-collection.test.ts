import { describe, expect, it } from 'vitest';
import { collectComplete, type CollectionPage } from './complete-collection';
import type { Result } from '@/features/shell/result';

const page = (rows: string[], number: number, total: number, pageSize = 2): Result<CollectionPage<string>> =>
  ({ status: 'available', data: { rows, page: number, pageSize, total, pageCount: Math.ceil(total / pageSize) } });
const read = (pages: Result<CollectionPage<string>>[]) => async (number: number) => pages[number - 1];
const key = (row: string) => row;

describe('collectComplete', () => {
  it('reads every page in order, including page two', async () => {
    expect(await collectComplete(read([page(['a', 'b'], 1, 3), page(['c'], 2, 3)]), key)).toEqual({ status: 'available', data: ['a', 'b', 'c'] });
    expect(await collectComplete(read([page([], 1, 0)]), key)).toEqual({ status: 'available', data: [] });
  });
  it('never returns a truncated or inconsistent collection as complete', async () => {
    const unavailable = { status: 'unavailable', reason: 'malformed' };
    expect(await collectComplete(read([page(['a', 'b'], 1, 3), { status: 'unavailable', reason: 'network' }]), key)).toEqual({ status: 'unavailable', reason: 'network' });
    expect(await collectComplete(read([page(['a', 'b'], 1, 3), page(['b'], 2, 3)]), key)).toEqual(unavailable);
    expect(await collectComplete(read([page(['a', 'b'], 1, 3), page(['c', 'd'], 2, 4)]), key)).toEqual(unavailable);
    expect(await collectComplete(read([page(['a'], 1, 3)]), key)).toEqual(unavailable);
    expect(await collectComplete(read([page(['a', 'b'], 2, 3)]), key)).toEqual(unavailable);
    expect(await collectComplete(read([page(['a', 'b'], 1, 5)]), key, { maxItems: 4 })).toEqual(unavailable);
    expect(await collectComplete(read([{ status: 'refused' }]), key)).toEqual({ status: 'refused' });
  });
});
