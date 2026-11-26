import { z } from 'zod';

/*
 * Phase 18 (18-15; D-14; 18-REVIEW WD-01): the value each changed field of a single-risk save was edited from, which
 * Strapi compares with the stored one. A base is the stored value, so a text base is bounded as the risk's text fields are
 * (65,535 characters), never lower; the contract's RiskMutationRequest.bases allows at most 64 keys. One schema for both
 * actions (the detail sheet's and the Risk Register's); each names the fields it sends with `basesNameSentFields`. Only
 * the two server actions import it, so no client module carries it.
 */
export const riskFieldBasesSchema = z.record(z.string().trim().min(1).max(64), z.union([z.string().max(65_535), z.number(), z.boolean(), z.null()]))
  .refine((bases) => Object.keys(bases).length <= 64);

/** Whether every base names a field the save sends (the action's refine). */
export function basesNameSentFields(input: { values: object; bases?: Readonly<Record<string, unknown>> | undefined }): boolean {
  return Object.keys(input.bases ?? {}).every((field) => field in input.values);
}
