import { describe, expect, it } from 'vitest';
import { draftAcknowledged, draftInputSchema, writingCount, type WritingOutcome } from './editor-state';
const writing = { documentId: 's'.repeat(24), homeworkId: 'h'.repeat(24), submissionText: 'current', submissionStatus: 'DRAFT' as const };
describe('draft acknowledgment', () => {
  it('acknowledges only current revision and exact persisted text', () => {
    const result: WritingOutcome = { status: 'saved', writing };
    expect(draftAcknowledged('current', 1, 1, result)).toBe(true);
    expect(draftAcknowledged('current', 2, 1, result)).toBe(false);
    expect(draftAcknowledged('newer', 1, 1, result)).toBe(false);
    expect(draftAcknowledged('current', 1, 1, { status: 'failed', message: 'lost' })).toBe(false);
  });
  it('allows the character boundary and rejects excess and lifecycle input', () => {
    const input = { scope: 'scope', homeworkId: writing.homeworkId, text: 'a'.repeat(100000) };
    expect(draftInputSchema.safeParse(input).success).toBe(true);
    expect(draftInputSchema.safeParse({ ...input, text: input.text + 'a' }).success).toBe(false);
    expect(draftInputSchema.safeParse({ ...input, submissionStatus: 'SUBMITTED' }).success).toBe(false);
    expect(draftInputSchema.safeParse({ ...input, submissionId: '../foreign' }).success).toBe(false);
  });
  it('counts advisory words without a minimum', () => {
    expect(writingCount(' \n ')).toEqual({ words: 0, characters: 3 });
    expect(writingCount('one\n two\tthree')).toEqual({ words: 3, characters: 14 });
  });
});
