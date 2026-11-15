import { afterEach, expect, it, vi } from 'vitest';
import { createAutosaveQueue, type SaveOutcome } from './autosave-queue';
import { completeSnapshot, selectOption } from './answer-snapshot';
import { testDefinition } from './test-data';
const empty = completeSnapshot(testDefinition, []);
const first = selectOption(empty, empty[0].questionId, 0, false);
const second = selectOption(first, empty[1].questionId, 1, true);
afterEach(() => vi.useRealTimers());
it('debounces for one second and coalesces the complete latest snapshot', async () => {
  vi.useFakeTimers(); const save = vi.fn(async answers => ({ status: 'available' as const, data: answers }));
  const queue = createAutosaveQueue(empty, save, () => {});
  queue.edit(first); await vi.advanceTimersByTimeAsync(500); queue.edit(second);
  await vi.advanceTimersByTimeAsync(999); expect(save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1); expect(save).toHaveBeenCalledExactlyOnceWith(second, 2);
  expect(queue.getState().acceptedRevision).toBe(2);
});
it('serializes overlap, ignores old acknowledgments for desired work and flushes clears', async () => {
  let finish!: (value: SaveOutcome) => void;
  const save = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockImplementation(async answers => ({ status: 'available', data: answers }));
  const queue = createAutosaveQueue(empty, save, () => {});
  queue.edit(first); const flushed = queue.flush(); queue.edit(second); queue.edit(empty);
  expect(save).toHaveBeenCalledTimes(1); expect(queue.getState().desired).toEqual(empty);
  finish({ status: 'available', data: first }); expect(await flushed).toBe(true);
  expect(save).toHaveBeenCalledTimes(2); expect(save.mock.calls[1]).toEqual([empty, 3]);
  expect(queue.getState().acceptedRevision).toBe(3); expect(queue.getState().desired).toEqual(empty);
});
it.each(['refused', 'expired', 'not-found', 'conflict'] as const)('retains selections on %s and blocks further writes', async status => {
  const save = vi.fn(async () => ({ status })); const queue = createAutosaveQueue(empty, save, () => {});
  queue.edit(first); expect(await queue.flush()).toBe(false); expect(queue.getState().desired).toEqual(first); expect(queue.getState().accepted).toEqual(empty);
  queue.edit(second); expect(await queue.flush()).toBe(false); expect(save).toHaveBeenCalledTimes(1); queue.cancel();
});
it('retains newer work after offline failure and retries the exact desired snapshot explicitly', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockImplementation(async answers => ({ status: 'available', data: answers }));
  const queue = createAutosaveQueue(empty, save, () => {}); queue.edit(first); expect(await queue.flush()).toBe(false);
  expect(queue.getState().acceptedRevision).toBe(0); expect(queue.getState().desired).toEqual(first);
  expect(await queue.flush()).toBe(true); expect(save.mock.calls[0]).toEqual(save.mock.calls[1]);
});
it('honours Retry-After without an automatic retry loop or false saved state', async () => {
  let now = 1000; const save = vi.fn().mockResolvedValueOnce({ status: 'rate-limited', retryAt: 2000 }).mockImplementation(async answers => ({ status: 'available', data: answers }));
  const queue = createAutosaveQueue(empty, save, () => {}, () => now); queue.edit(first); expect(await queue.flush()).toBe(false);
  expect(await queue.flush()).toBe(false); expect(save).toHaveBeenCalledTimes(1);
  now = 2000; expect(await queue.flush()).toBe(true); expect(save).toHaveBeenCalledTimes(2);
});
it('expiry cancel prevents queued newer work while a pending acknowledgment remains truthful', async () => {
  let finish!: (value: SaveOutcome) => void;
  const save = vi.fn(() => new Promise<SaveOutcome>(resolve => { finish = resolve; })); const queue = createAutosaveQueue(empty, save, () => {});
  queue.edit(first); const pending = queue.flush(); queue.edit(second); queue.cancel(); finish({ status: 'available', data: first }); await pending;
  expect(save).toHaveBeenCalledTimes(1); expect(queue.getState().desired).toEqual(second); expect(queue.getState().acceptedRevision).toBe(1); expect(await queue.flush()).toBe(false);
});
it('two tabs have independent queues and the last accepted replacement wins on the server', async () => {
  let server = empty; const save = async (answers: typeof empty) => { server = answers; return { status: 'available' as const, data: answers }; };
  const a = createAutosaveQueue(empty, save, () => {}), b = createAutosaveQueue(empty, save, () => {});
  a.edit(first); await a.flush(); b.edit(second); await b.flush(); expect(server).toEqual(second); expect(a.getState().accepted).toEqual(first);
});
it('concurrent flush callers share one transport and finish only after the newest revision', async () => {
  let finish!: (value: SaveOutcome) => void;
  const save = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockImplementation(async answers => ({ status: 'available', data: answers }));
  const queue = createAutosaveQueue(empty, save, () => {}); queue.edit(first);
  const one = queue.flush(), two = queue.flush(); queue.edit(second);
  finish({ status: 'available', data: first }); expect(await one).toBe(true); expect(await two).toBe(true); expect(save).toHaveBeenCalledTimes(2); expect(queue.getState().acceptedRevision).toBe(2);
});
