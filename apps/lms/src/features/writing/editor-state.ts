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
export function draftAcknowledged(text: string, revision: number, acceptedRevision: number, outcome: WritingOutcome) {
  return outcome.status === 'saved' && outcome.writing.submissionStatus === 'DRAFT'
    && outcome.writing.submissionText === text && revision === acceptedRevision;
}
/** Submission time as supplied by the server, shown in UTC so every reader sees the same instant. */
export function submittedLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : `${new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(date)} UTC`;
}
