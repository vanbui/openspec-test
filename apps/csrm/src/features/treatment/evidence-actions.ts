'use server';

import { z } from 'zod';

import type { ConflictReason } from '@/lib/api/conflict-reasons';
import { attachmentAddRefusal, attachmentFileRefusal, downloadCheckFailedMessage } from '@/lib/api/refusal-copy';
import { EVIDENCE_CLOSED } from '@/lib/api/treatment-refusal-copy';
import { formatFileSize } from '@/lib/files/format-file-size';

import { downloadEvidence, setEvidenceRemoval, uploadEvidence, type TreatmentEvidence } from './evidence-service';
import { revalidateTreatmentSurfaces } from './treatment-revalidation';

/*
 * Phase 20 (20-17; D-18; 20-UI-SPEC §3.5, §15 Y1): evidence as Server Actions. Family O's sentences read `evidence` where
 * they say `this request’s files`, and ATTACHMENTS_CLOSED reads Y1's evidence sentence. A download returns only bytes the
 * shared validator checked. The owner page's path takes multipart posts up to the attachment ceiling
 * (lib/security/action-body-limit.ts).
 */
export type EvidenceActionResult<T> = { ok: true; data: T } | { ok: false; message: string; reason?: ConflictReason };
export type EvidenceDownloadActionResult = { ok: true; fileName: string; contentType: string; bytes: Uint8Array } | { ok: false; message: string };

const id = z.string().trim().min(1).max(255);

function asEvidence(message: string, reason?: ConflictReason): string {
  if (reason === 'ATTACHMENTS_CLOSED') return EVIDENCE_CLOSED;
  return message.replaceAll('this request’s files', 'evidence');
}

/*
 * WT-11 (§3.4; 20-17's "files through 14's composer files"): a file added with a progress note names the note
 * (TreatmentEvidenceUploadRequest's `noteId`), so the list links it there; a file added directly names none.
 */
export async function uploadEvidenceAction(form: FormData): Promise<EvidenceActionResult<TreatmentEvidence>> {
  const riskId = id.safeParse(form instanceof FormData ? form.get('riskId') : null);
  const file = form instanceof FormData ? form.get('file') : null;
  const sentNote = form instanceof FormData ? form.get('noteId') : null;
  const noteId = sentNote === null ? null : id.safeParse(sentNote);
  if (!riskId.success || !(file instanceof File) || file.size === 0 || (noteId !== null && !noteId.success)) return { ok: false, message: asEvidence(attachmentAddRefusal({ status: 400 }).message) };
  const result = noteId === null ? await uploadEvidence(riskId.data, file) : await uploadEvidence(riskId.data, file, noteId.data);
  if (!result.error) {
    revalidateTreatmentSurfaces(riskId.data);
    return { ok: true, data: result.data };
  }
  const { status, reason, detection } = result.error;
  const refusal = attachmentAddRefusal({ ...(status === undefined ? {} : { status }), ...(reason ? { reason } : {}), ...(detection ? { detection } : {}), sizeLabel: formatFileSize(file.size) });
  return { ok: false, message: asEvidence(refusal.message, reason), ...(reason ? { reason } : {}) };
}

const removalSchema = z.object({ riskId: id, evidenceId: id, removed: z.boolean() }).strict();

export async function setEvidenceRemovalAction(input: unknown): Promise<EvidenceActionResult<TreatmentEvidence>> {
  const parsed = removalSchema.safeParse(input);
  const action = parsed.success && !parsed.data.removed ? 'restore' : 'remove';
  if (!parsed.success) return { ok: false, message: asEvidence(attachmentFileRefusal(action, { status: 400 }).message) };
  const result = await setEvidenceRemoval(parsed.data.riskId, parsed.data.evidenceId, parsed.data.removed);
  if (!result.error) {
    revalidateTreatmentSurfaces(parsed.data.riskId);
    return { ok: true, data: result.data };
  }
  const { status, reason } = result.error;
  return { ok: false, message: asEvidence(attachmentFileRefusal(action, { ...(status === undefined ? {} : { status }), ...(reason ? { reason } : {}) }).message, reason), ...(reason ? { reason } : {}) };
}

const downloadSchema = z.object({ riskId: id, evidenceId: id }).strict();

export async function downloadEvidenceAction(input: unknown): Promise<EvidenceDownloadActionResult> {
  const parsed = downloadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: asEvidence(attachmentFileRefusal('download', { status: 400 }).message) };
  const result = await downloadEvidence(parsed.data.riskId, parsed.data.evidenceId);
  if (!result.error) return { ok: true, ...result.data };
  if ('kind' in result.error && result.error.kind === 'file-check') return { ok: false, message: downloadCheckFailedMessage };
  const { status, reason } = result.error as { status?: number; reason?: ConflictReason };
  return { ok: false, message: asEvidence(attachmentFileRefusal('download', { ...(status === undefined ? {} : { status }), ...(reason ? { reason } : {}) }).message, reason) };
}
