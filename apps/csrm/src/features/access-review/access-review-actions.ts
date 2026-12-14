'use server';

import { z } from 'zod';

import { CHANGE_SUBJECT_TYPES } from './access-review-domain';
import type { ConfigurationChangeList } from './access-review-schema';
import { listConfigurationChanges } from './access-review-service';

/*
 * Phase 22 (22-19; D-12; X-29): a record's own changes when its history sheet opens, the change log's read filtered to
 * the subject. Strapi decides who may read it (the Admin alone); a refusal or failure reaches the sheet as a status.
 */

const historyInputSchema = z.object({
  subjectType: z.enum(CHANGE_SUBJECT_TYPES),
  subjectRef: z.string().min(1).max(80),
}).strict();

export type ChangeHistoryResult = { ok: true; data: ConfigurationChangeList } | { ok: false; status: number };

/** The first page of the subject's changes, newest first; nothing is revalidated. */
export async function readChangeHistoryAction(input: unknown): Promise<ChangeHistoryResult> {
  const parsed = historyInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const result = await listConfigurationChanges({ ...parsed.data, page: 1, pageSize: 25 });
  return result.error ? { ok: false, status: result.error.status ?? 500 } : { ok: true, data: result.data };
}
