import type { DraftInput, WritingOutcome } from './editor-state';

/** One explicit confirmation flushes its captured text before the dedicated transition. */
export async function saveThenSubmit(input: DraftInput, save: (input: DraftInput) => Promise<WritingOutcome>, submit: (input: DraftInput) => Promise<WritingOutcome>): Promise<WritingOutcome> {
  if (!input.text.trim()) return { status: 'failed', message: 'Write your response before submitting.' };
  const saved = await save(input);
  if (saved.status === 'submitted' && saved.writing.submissionText === input.text && saved.writing.submissionStatus === 'SUBMITTED') return saved;
  if (saved.status === 'submitted') return { status: 'failed', message: 'We could not confirm the latest writing.' };
  if (saved.status !== 'saved' || saved.writing.submissionText !== input.text || saved.writing.submissionStatus !== 'DRAFT') return saved.status === 'saved' ? { status: 'failed', message: 'We could not confirm the latest draft.' } : saved;
  return submit({ ...input, submissionId: saved.writing.documentId, recover: false });
}
