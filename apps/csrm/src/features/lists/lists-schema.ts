import 'server-only';

import { z } from 'zod';

import { LIST_LABEL_MAX_LENGTH, normaliseListLabel, type ListDivision } from './lists-domain';

/*
 * Phase 22 (22-21; D-19): closed parsers for 22-10's nine list operations, bound exactly as the contract declares them
 * (RequestListsResponse, RequestListDivisionResponse), so contract-response-parity.test.ts proves them, and the Server
 * Actions' inputs. Server-only: the editor island reads the zod-free domain module (D-24).
 */

const entryId = z.string().min(1).max(200);
const label = z.string().min(1).max(LIST_LABEL_MAX_LENGTH);
const count = z.number().int().min(0);

export const requestListBusinessUnitSchema = z.object({
  id: entryId,
  label,
  position: count,
  isActive: z.boolean(),
  retiredWithDivision: z.boolean(),
  usedOn: count,
}).strict();

export const requestListDivisionSchema = z.object({
  id: entryId,
  label,
  position: count,
  isActive: z.boolean(),
  usedOn: count,
  businessUnits: z.array(requestListBusinessUnitSchema),
}).strict();

export const requestListsResponseSchema = z.object({ data: z.array(requestListDivisionSchema) }).strict();
export const requestListDivisionResponseSchema = z.object({ data: requestListDivisionSchema }).strict();

export type RequestListsResponse = z.infer<typeof requestListsResponseSchema>;
export type RequestListDivisionResponse = z.infer<typeof requestListDivisionResponseSchema>;

/** A served division as the editor holds it. */
export function asListDivision(division: z.infer<typeof requestListDivisionSchema>): ListDivision {
  return { ...division, businessUnits: division.businessUnits.map((unit) => ({ ...unit })) };
}

/* The actions' inputs: ids as served, a label normalised as Strapi normalises it, a position from 0. */
const labelInput = z.string().transform(normaliseListLabel).pipe(label);

export const createDivisionInputSchema = z.object({ label: labelInput }).strict();
export const createBusinessUnitInputSchema = z.object({ divisionId: entryId, label: labelInput }).strict();
export const entryInputSchema = z.object({ id: entryId }).strict();
export const updateEntryInputSchema = z.union([
  z.object({ id: entryId, label: labelInput }).strict(),
  z.object({ id: entryId, position: count }).strict(),
]);
