import { treatmentRefusal } from '@/lib/api/treatment-refusal-copy';

import { uploadEvidenceAction } from './evidence-actions';
import type { TreatmentEvidence } from './evidence-service';
import type { NotAddedFile } from './not-added-files';

/*
 * Phase 20 (20-17; D-18; X-20; 20-UI-SPEC §3.5): the treatment's evidence files sent one at a time, from the evidence
 * field, with a progress note (WT-11, `noteId`) or after a completion (WT-11, §4.2). Every file is sent; each one Strapi
 * refuses, or that fails on the way, is named with its reason, and the files after it are still sent.
 */
export async function sendEvidenceFiles(
  riskId: string,
  files: readonly File[],
  { noteId, onAdded }: { noteId?: string; onAdded?: (file: TreatmentEvidence) => void } = {},
): Promise<readonly NotAddedFile[]> {
  const notAdded: NotAddedFile[] = [];
  for (const file of files) {
    const form = new FormData();
    form.set('riskId', riskId);
    form.set('file', file, file.name);
    if (noteId !== undefined) form.set('noteId', noteId);
    try {
      const result = await uploadEvidenceAction(form);
      if (result.ok) onAdded?.(result.data);
      else notAdded.push({ name: file.name, message: result.message });
    } catch {
      /* WT-07 (§15 Y1): a file that fails on the way says so; the files after it are still sent. */
      notAdded.push({ name: file.name, message: treatmentRefusal({}).body });
    }
  }
  return notAdded;
}
