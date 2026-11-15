import { expect, it, vi } from 'vitest';
import { createAutosaveQueue } from './autosave-queue';
import { createSubmitState } from './submit-state';
import type { SaveOutcome } from './autosave-queue';
const initial = [{ questionId: 'q'.repeat(24), selectedOptionIndices: [] as number[] }];
const changed = [{ ...initial[0], selectedOptionIndices: [1] }];
it('cancels debounce by flushing latest snapshot and waits for acknowledgment before bodyless submit; duplicate clicks are blocked', async () => {
  vi.useFakeTimers();
  try {
    let finish!: (outcome: SaveOutcome) => void;
    const save = vi.fn(() => new Promise<SaveOutcome>(resolve => { finish = resolve; }));
    const submit = vi.fn(async () => ({ status: 'available' as const, data: { documentId: 'a'.repeat(24) } }));
    const queue = createAutosaveQueue(initial, save, () => {}); queue.edit(changed);
    const send = createSubmitState(queue, submit, () => false);
    const flight = send(); expect(save).toHaveBeenCalledWith(changed, 1); expect(submit).not.toHaveBeenCalled();
    expect(await send()).toEqual({ status: 'busy' });
    finish({ status: 'available', data: changed }); expect((await flight).status).toBe('available');
    await vi.advanceTimersByTimeAsync(2000); expect(save).toHaveBeenCalledOnce(); expect(submit).toHaveBeenCalledOnce(); expect(await send()).toEqual({ status: 'busy' });
  } finally { vi.useRealTimers(); }
});
it('failed flush retains desired selections and permits explicit recovery without submitting', async () => {
  const save = vi.fn().mockResolvedValueOnce({ status: 'unavailable', reason: 'network' }).mockResolvedValue({ status: 'available', data: changed });
  const queue = createAutosaveQueue(initial, save, () => {}); queue.edit(changed);
  const submit = vi.fn(async () => ({ status: 'available' as const, data: { documentId: 'a'.repeat(24) } }));
  const send = createSubmitState(queue, submit, () => false);
  expect(await send()).toEqual({ status: 'save-failed' }); expect(queue.getState().desired).toEqual(changed); expect(submit).not.toHaveBeenCalled();
  expect((await send()).status).toBe('available'); queue.cancel();
});
it('expiry cancels pending local edits, waits for an existing save and submits only persisted answers', async () => {
  let finish!: (outcome: SaveOutcome) => void;
  const save = vi.fn(() => new Promise<SaveOutcome>(resolve => { finish = resolve; }));
  const queue = createAutosaveQueue(initial, save, () => {}); queue.edit(changed); const saving = queue.flush(); queue.edit(initial);
  const submit = vi.fn(async () => ({ status: 'available' as const, data: { documentId: 'a'.repeat(24) } }));
  const sending = createSubmitState(queue, submit, () => true)(); expect(submit).not.toHaveBeenCalled();
  finish({ status: 'available', data: changed }); await saving; expect((await sending).status).toBe('available');
  expect(save).toHaveBeenCalledOnce(); expect(queue.getState().accepted).toEqual(changed); expect(queue.getState().desired).toEqual(initial);
});
it('expiry during a failed manual flush still submits persisted answers without retrying a save', async () => {
  let expired = false;
  const queue = createAutosaveQueue(initial, async () => { expired = true; return { status: 'conflict' }; }, () => {}); queue.edit(changed);
  const submit = vi.fn(async () => ({ status: 'available' as const, data: { documentId: 'a'.repeat(24) } }));
  expect((await createSubmitState(queue, submit, () => expired)()).status).toBe('available'); expect(submit).toHaveBeenCalledOnce(); expect(await queue.flush()).toBe(false);
});
it('uncertain transport never becomes success by inference and permits a reconciled retry', async () => {
  const queue = createAutosaveQueue(initial, vi.fn(), () => {});
  const submit = vi.fn().mockRejectedValueOnce(new Error('lost response')).mockResolvedValueOnce({ status: 'expired' });
  const send = createSubmitState(queue, submit, () => false);
  expect(await send()).toEqual({ status: 'unavailable', reason: 'network' }); expect(await send()).toEqual({ status: 'expired' });
});
