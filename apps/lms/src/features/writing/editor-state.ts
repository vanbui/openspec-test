
import { centreDateText } from '@/lib/format';
import { z } from 'zod';
import { documentIdSchema } from './writing-schema';

export const writingTextSchema = z.string().max(100000, 'Keep your writing to 100,000 characters or fewer before saving.');
export const draftInputSchema = z.strictObject({
  homeworkId: documentIdSchema, submissionId: documentIdSchema.optional(), text: writingTextSchema,
  scope: z.string().min(1), recover: z.boolean().default(false),
});
export type DraftInput = z.input<typeof draftInputSchema>;
export type OwnWriting = { documentId: string; submissionText: string; submissionStatus: 'DRAFT' | 'SUBMITTED'; homeworkId: string; submittedAt?: string };
export type WritingOutcome =
  | { status: 'saved'; writing: OwnWriting }
  | { status: 'submitted'; writing: OwnWriting }
  | { status: 'recovery'; candidates: { documentId: string; submissionStatus: 'DRAFT' | 'SUBMITTED' }[] }
  | { status: 'failed' | 'refused' | 'expired' | 'replaced'; message: string; reload?: string };
export function writingCount(text: string) {
  return { words: text.trim() ? text.trim().split(/\s+/u).length : 0, characters: text.length };
}
/** The character limit stays out of sight until the Student is near it (STU-17, P15-P2-06). */
export const WRITING_CHARACTER_LIMIT = 100000;
export function characterNotice(characters: number): string | undefined {
  if (characters < WRITING_CHARACTER_LIMIT * 0.9) return undefined;
  return `${characters.toLocaleString('en-AU')} of ${WRITING_CHARACTER_LIMIT.toLocaleString('en-AU')} characters`;
}
export function draftAcknowledged(text: string, revision: number, acceptedRevision: number, outcome: WritingOutcome) {
  return outcome.status === 'saved' && outcome.writing.submissionStatus === 'DRAFT'
    && outcome.writing.submissionText === text && revision === acceptedRevision;
}
/** Submission instant displayed in centre time. */
export function submittedLabel(value: string) {
  return centreDateText(value) ?? '';
}
