import 'server-only';

import { z } from 'zod';

import type { SharedView } from './shared-views-domain';

/*
 * Phase 22 (22-23; D-20): closed parsers for 22-13's five shared-view operations, bound exactly as the contract declares
 * them (SharedViewListResponse, SharedViewResponse), so contract-response-parity.test.ts proves them, and the Server
 * Actions' inputs. Server-only: the page's island reads the zod-free domain module (D-24).
 */

const documentId = z.string().min(1).max(255);
const viewName = z.string().min(1).max(80);

export const sharedViewGovernanceItemSchema = z.object({
  id: documentId,
  viewKey: z.enum(['assessment-risks', 'risk-register']),
  name: viewName,
  owner: z.object({
    documentId,
    displayName: z.string().max(255),
    accountStatus: z.enum(['active', 'inactive']),
    holdsSecurityAnalyst: z.boolean(),
  }).strict(),
  ownerNeedsReplacing: z.boolean(),
  sharedAt: z.string().nullable(),
  updatedAt: z.string(),
}).strict();

const pagination = z.object({
  page: z.number().int().min(1),
  pageSize: z.union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)]),
  pageCount: z.number().int().min(0),
  total: z.number().int().min(0),
}).strict();

export const sharedViewListResponseSchema = z.object({
  data: z.array(sharedViewGovernanceItemSchema).max(100),
  meta: z.object({ pagination }).strict(),
}).strict();

export const sharedViewResponseSchema = z.object({
  data: sharedViewGovernanceItemSchema,
  meta: z.object({ changeId: documentId.nullable() }).strict(),
}).strict();

export type SharedViewListResponse = z.infer<typeof sharedViewListResponseSchema>;
export type SharedViewResponse = z.infer<typeof sharedViewResponseSchema>;

/** A served view as the page holds it. */
export function asSharedView(item: z.infer<typeof sharedViewGovernanceItemSchema>): SharedView {
  return { ...item, owner: { ...item.owner } };
}

/* The actions' inputs: ids and instants as served, a name trimmed as Strapi trims it. */
const instant = z.string().min(1).max(64);
const changeId = documentId;

export const renameSharedViewInputSchema = z.object({
  id: documentId,
  name: z.string().transform((value) => value.trim()).pipe(viewName),
  expectedUpdatedAt: instant,
}).strict();

export const unshareSharedViewInputSchema = z.object({ id: documentId, expectedUpdatedAt: instant }).strict();

export const restoreSharedViewSharingInputSchema = z.object({ id: documentId, undoOf: changeId }).strict();

export const transferSharedViewInputSchema = z.union([
  z.object({ id: documentId, ownerId: documentId, expectedUpdatedAt: instant }).strict(),
  z.object({ id: documentId, ownerId: documentId, undoOf: changeId }).strict(),
]);
