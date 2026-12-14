import { z } from 'zod';
import { commitInputSchema, importKindSchema } from './schema';
import type { CommitResult } from './service';

// Local review metadata validates the acknowledgement; it never grants permission or enters the wire body.
export const retryReviewSchema = z.strictObject({ kind: importKindSchema, creates: z.number().int().min(1).max(1000) });
export const pendingCommitSchema = z.strictObject({ input: commitInputSchema, review: retryReviewSchema });
export type PendingCommit = z.infer<typeof pendingCommitSchema>;
const key = 'lms:pending-import-commit';
export function readPendingCommit(): PendingCommit | undefined {
  try {
    const parsed = pendingCommitSchema.safeParse(JSON.parse(sessionStorage.getItem(key) ?? 'null'));
    return parsed.success ? parsed.data : undefined;
  } catch { return undefined; }
}
export function savePendingCommit(pending: PendingCommit): boolean {
  try {
    const parsed = pendingCommitSchema.parse(pending), prior = readPendingCommit();
    if (prior && JSON.stringify(prior) !== JSON.stringify(parsed)) return false;
    sessionStorage.setItem(key, JSON.stringify(parsed)); return true;
  }
  catch { return false; }
}
export function clearPendingCommit(requestId: string) {
  try { if (readPendingCommit()?.input.requestId === requestId) sessionStorage.removeItem(key); } catch { /* Recovery stays in memory. */ }
}
export function commitOutcomeResolved(result: CommitResult): boolean {
  return !['uncertain', 'expired', 'refused', 'rate-limited'].includes(result.status);
}
export function commitRecoveryMessage(result: Exclude<CommitResult, { status: 'created' }>): string {
  switch (result.status) {
    case 'stale': return 'The records used by this preview have changed. No records were created. Upload the CSV again to create a fresh preview.';
    case 'preview-expired': return 'This preview has expired. No records were created. Choose the CSV again to review it.';
    case 'uncertain': return (result.reason === 'malformed' ? 'The import response could not be validated. ' : '') + "We couldn't confirm whether records were created. Retry the same import commit to confirm its recorded outcome. Leaving this page does not cancel a request already accepted.";
    case 'conflict': return 'This request identity was already used with different import details. Review the import in Audit before creating a new preview.';
    case 'self-refused': return 'You cannot add yourself as a Tutor. No records were created.';
    case 'refused': return 'Your account no longer has access to commit this import.';
    case 'not-found': return 'This preview is no longer available. Review the import in Audit or create a new preview.';
    case 'expired': return 'Your session has ended. Sign in again to review the import.';
    case 'rate-limited': return 'Please wait before trying again.';
    default: return 'This import cannot be committed. Review the preview and create a fresh preview before continuing.';
  }
}
