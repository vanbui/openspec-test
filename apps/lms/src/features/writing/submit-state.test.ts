import { describe, expect, it, vi } from 'vitest';
import { saveThenSubmit } from './submit-state';
import type { WritingOutcome } from './editor-state';
const input = { scope: 'scope', homeworkId: 'h'.repeat(24), text: 'latest' };
const writing = { documentId: 's'.repeat(24), homeworkId: input.homeworkId, submissionText: input.text, submissionStatus: 'DRAFT' as const };
describe('confirmed submission ordering', () => {
  it('waits for acknowledgment and submits with the returned id', async () => {
    let resolve!: (result: WritingOutcome) => void;
    const save = vi.fn(() => new Promise<WritingOutcome>(done => { resolve = done; }));
    const submit = vi.fn(async (): Promise<WritingOutcome> => ({ status: 'submitted', writing: { ...writing, submissionStatus: 'SUBMITTED' } }));
    const pending = saveThenSubmit(input, save, submit);
    expect(submit).not.toHaveBeenCalled();
    resolve({ status: 'saved', writing });
    expect((await pending).status).toBe('submitted');
    expect(submit).toHaveBeenCalledWith({ ...input, submissionId: writing.documentId, recover: false });
  });
  it.each(['failed', 'refused', 'expired', 'recovery'] as const)('does not submit after %s', async status => {
    const submit = vi.fn();
    const result: WritingOutcome = status === 'recovery' ? { status, candidates: [] } : { status, message: 'failure' };
    expect(await saveThenSubmit(input, async () => result, submit)).toEqual(result);
    expect(submit).not.toHaveBeenCalled();
  });
  it('refuses stale acknowledgment and blank confirmation', async () => {
    const submit = vi.fn(); const save = vi.fn(async (): Promise<WritingOutcome> => ({ status: 'saved', writing: { ...writing, submissionText: 'stale' } }));
    expect((await saveThenSubmit(input, save, submit)).status).toBe('failed');
    expect((await saveThenSubmit({ ...input, text: '  ' }, save, submit)).status).toBe('failed');
    expect(save).toHaveBeenCalledTimes(1); expect(submit).not.toHaveBeenCalled();
  });
  it('accepts only server-proven already submitted current writing', async () => {
    const submit = vi.fn();
    const result: WritingOutcome = { status: 'submitted', writing: { ...writing, submissionStatus: 'SUBMITTED' } };
    expect(await saveThenSubmit(input, async () => result, submit)).toEqual(result);
    expect((await saveThenSubmit(input, async () => ({ ...result, writing: { ...result.writing, submissionText: 'stale' } }), submit)).status).toBe('failed');
    expect(submit).not.toHaveBeenCalled();
  });
});
